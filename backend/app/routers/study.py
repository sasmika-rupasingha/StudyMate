"""Courses, topics, PDFs, flashcards, reviews, quizzes, exams, the plan and insights. All scoped to the signed-in user."""

import io
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from ..config import get_settings
from ..db import get_db
from ..deps import current_user, owned
from ..errors import ApiError
from ..generate import make_cards, quiz_from_cards
from ..insights import topic_stats
from ..planner import CourseInfo, TopicInfo, plan
from ..schemas import AttemptIn, CardEdit, CardIn, CourseIn, ExamIn, FocusIn, Id, ReviewIn, TopicIn
from ..security import limiter, new_id
from ..srs import preview, review

# The frontend sends ?topicId=...; FastAPI would otherwise expect ?topic_id=...
TopicParam = Annotated[Id, Query(alias="topicId")]

router = APIRouter(tags=["study"])

COLORS = ["#2F4BC7", "#B5465B", "#2E7D6B", "#B7791F", "#6B4FB3", "#3A7CA5"]


def today() -> date:
    return date.today()


def course_json(c: m.Course, topics: list[m.Topic], counts: dict[str, int]) -> dict:
    return {
        "id": c.id,
        "name": c.name,
        "code": c.code,
        "color": c.color,
        "topics": [{"id": t.id, "name": t.name, "cards": counts.get(t.id, 0)} for t in topics if t.course_id == c.id],
    }


def card_json(c: m.Card, t: date | None = None) -> dict:
    out = {
        "id": c.id,
        "topicId": c.topic_id,
        "front": c.front,
        "back": c.back,
        "source": c.source,
        "due": c.due,
        "reps": c.reps,
        "lapses": c.lapses,
        "interval": c.interval,
    }
    if t:
        out["next"] = preview(c.ease, c.interval, c.reps, c.lapses, t)
    return out


# ---------- courses & topics ----------


@router.get("/courses")
def list_courses(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    courses = db.scalars(select(m.Course).where(m.Course.user_id == user.id).order_by(m.Course.name)).all()
    topics = db.scalars(select(m.Topic).where(m.Topic.user_id == user.id).order_by(m.Topic.name)).all()
    counts = dict(
        db.execute(
            select(m.Card.topic_id, func.count()).where(m.Card.user_id == user.id).group_by(m.Card.topic_id)
        ).all()
    )
    return [course_json(c, topics, counts) for c in courses]


@router.post("/courses", status_code=201)
def create_course(body: CourseIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    n = db.scalar(select(func.count()).select_from(m.Course).where(m.Course.user_id == user.id)) or 0
    if n >= 50:
        raise ApiError(422, "limit", "You can have up to 50 courses.")
    c = m.Course(
        id=new_id(),
        user_id=user.id,
        name=body.name,
        code=body.code,
        color=body.color if body.color != "#2F4BC7" else COLORS[n % len(COLORS)],
    )
    db.add(c)
    db.commit()
    return course_json(c, [], {})


@router.put("/courses/{course_id}")
def update_course(
    course_id: Id, body: CourseIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    c = owned(db, m.Course, course_id, user, "Course")
    c.name, c.code, c.color = body.name, body.code, body.color
    db.commit()
    return {"id": c.id, "name": c.name, "code": c.code, "color": c.color}


@router.delete("/courses/{course_id}", status_code=204)
def delete_course(course_id: Id, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    c = owned(db, m.Course, course_id, user, "Course")
    for model in (m.Exam, m.Document):
        for row in db.scalars(select(model).where(model.course_id == c.id)):
            db.delete(row)
    for t in db.scalars(select(m.Topic).where(m.Topic.course_id == c.id)):
        _delete_topic_rows(db, t)
    db.delete(c)
    db.commit()
    return Response(status_code=204)


@router.post("/topics", status_code=201)
def create_topic(body: TopicIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    owned(db, m.Course, body.course_id, user, "Course")
    t = m.Topic(id=new_id(), user_id=user.id, course_id=body.course_id, name=body.name)
    db.add(t)
    db.commit()
    return {"id": t.id, "courseId": t.course_id, "name": t.name, "cards": 0}


def _delete_topic_rows(db: Session, t: m.Topic) -> None:
    for model in (m.Card, m.QuizAttempt, m.Document):
        for row in db.scalars(select(model).where(model.topic_id == t.id)):
            db.delete(row)
    for f in db.scalars(select(m.FocusSession).where(m.FocusSession.topic_id == t.id)):
        f.topic_id = None
    db.delete(t)


@router.delete("/topics/{topic_id}", status_code=204)
def delete_topic(topic_id: Id, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    _delete_topic_rows(db, owned(db, m.Topic, topic_id, user, "Topic"))
    db.commit()
    return Response(status_code=204)


# ---------- PDFs -> cards ----------


@router.post("/documents", status_code=201)
async def upload_document(
    course_id: Id = Form(alias="courseId"),
    topic_name: str = Form(default="", alias="topicName", max_length=160),
    file: UploadFile = File(...),
    user: m.User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    s = get_settings()
    owned(db, m.Course, course_id, user, "Course")
    if not limiter.allow(f"ai:{user.id}", s.ai_rate_limit_per_hour, window=3600):
        raise ApiError(429, "rate_limited", "You've uploaded a lot this hour. Please try again later.")

    limit = s.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise ApiError(413, "too_large", f"PDFs can be up to {s.max_upload_mb} MB.")
    # Check the actual bytes, not just the name or the browser's content type.
    if not data.startswith(b"%PDF-"):
        raise ApiError(415, "not_pdf", "That file isn't a PDF.")
    try:
        reader = PdfReader(io.BytesIO(data))
        if reader.is_encrypted:
            raise ApiError(422, "encrypted", "This PDF is password-protected. Please upload an unlocked copy.")
        pages = len(reader.pages)
        text = "\n".join((p.extract_text() or "") for p in reader.pages[:200])
    except (PdfReadError, ValueError, KeyError) as exc:
        raise ApiError(422, "unreadable", "This PDF couldn't be read.") from exc
    if len(text.strip()) < 200:
        raise ApiError(422, "no_text", "No text found. Scanned PDFs (photos of pages) aren't supported yet.")

    original = Path(file.filename or "notes.pdf").name[:200]
    topic = m.Topic(
        id=new_id(), user_id=user.id, course_id=course_id, name=topic_name.strip() or Path(original).stem[:160]
    )
    db.add(topic)
    db.flush()  # the topic row must exist before the document and cards that point to it

    # Stored under a random name, outside anything that is served to the browser.
    folder = Path(s.upload_dir)
    folder.mkdir(parents=True, exist_ok=True)
    stored = f"{new_id()}.pdf"
    (folder / stored).write_bytes(data)

    drafts, generator = make_cards(text)
    db.add(
        m.Document(
            id=new_id(),
            user_id=user.id,
            course_id=course_id,
            topic_id=topic.id,
            filename=original,
            stored_name=stored,
            size=len(data),
            pages=pages,
            text=text[:200_000],
            generator=generator,
        )
    )
    t = today().isoformat()
    for d in drafts:
        db.add(
            m.Card(id=new_id(), user_id=user.id, topic_id=topic.id, front=d.front, back=d.back, source=generator, due=t)
        )
    try:
        db.commit()
    except Exception:
        db.rollback()
        (folder / stored).unlink(missing_ok=True)  # don't leave an orphaned file behind
        raise
    return {"topicId": topic.id, "topic": topic.name, "cards": len(drafts), "pages": pages, "generator": generator}


@router.get("/documents")
def list_documents(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(m.Document).where(m.Document.user_id == user.id).order_by(m.Document.created_at.desc()))
    return [
        {
            "id": d.id,
            "courseId": d.course_id,
            "topicId": d.topic_id,
            "filename": d.filename,
            "pages": d.pages,
            "size": d.size,
            "generator": d.generator,
        }
        for d in rows
    ]


# ---------- cards & review ----------


@router.get("/cards")
def list_cards(topic_id: TopicParam, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    owned(db, m.Topic, topic_id, user, "Topic")
    rows = db.scalars(
        select(m.Card).where(m.Card.user_id == user.id, m.Card.topic_id == topic_id).order_by(m.Card.created_at)
    )
    return [card_json(c) for c in rows]


@router.post("/cards", status_code=201)
def create_card(body: CardIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    owned(db, m.Topic, body.topic_id, user, "Topic")
    c = m.Card(
        id=new_id(),
        user_id=user.id,
        topic_id=body.topic_id,
        front=body.front,
        back=body.back,
        source="manual",
        due=today().isoformat(),
    )
    db.add(c)
    db.commit()
    return card_json(c)


@router.put("/cards/{card_id}")
def edit_card(card_id: Id, body: CardEdit, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    c = owned(db, m.Card, card_id, user, "Card")
    c.front, c.back = body.front, body.back
    db.commit()
    return card_json(c)


@router.delete("/cards/{card_id}", status_code=204)
def delete_card(card_id: Id, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    db.delete(owned(db, m.Card, card_id, user, "Card"))
    db.commit()
    return Response(status_code=204)


@router.get("/review/due")
def due_cards(
    topic_id: Annotated[Id | None, Query(alias="topicId")] = None,
    limit: int = 50,
    user: m.User = Depends(current_user),
    db: Session = Depends(get_db),
) -> dict:
    t = today()
    q = select(m.Card).where(m.Card.user_id == user.id, m.Card.due <= t.isoformat())
    if topic_id:
        q = q.where(m.Card.topic_id == topic_id)
    total = db.scalar(select(func.count()).select_from(q.subquery())) or 0
    rows = db.scalars(q.order_by(m.Card.due, m.Card.created_at).limit(max(1, min(limit, 200))))
    return {"total": total, "cards": [card_json(c, t) for c in rows]}


@router.post("/cards/{card_id}/review")
def review_card(
    card_id: Id, body: ReviewIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    c = owned(db, m.Card, card_id, user, "Card")
    s = review(c.ease, c.interval, c.reps, c.lapses, body.grade, today())
    c.ease, c.interval, c.reps, c.lapses, c.due = s.ease, s.interval, s.reps, s.lapses, s.due
    c.last_reviewed = datetime.now(UTC)
    db.commit()
    return card_json(c)


# ---------- quiz ----------


@router.get("/quiz")
def quiz(
    topic_id: TopicParam, n: int = 10, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    topic = owned(db, m.Topic, topic_id, user, "Topic")
    cards = db.execute(
        select(m.Card.id, m.Card.front, m.Card.back).where(m.Card.user_id == user.id, m.Card.topic_id == topic_id)
    ).all()
    if len(cards) < 4:
        raise ApiError(422, "too_few_cards", "A quiz needs at least 4 cards in this topic.")
    # Wrong answers come from the same course so they look plausible.
    pool = db.scalars(
        select(m.Card.back)
        .join(m.Topic, m.Topic.id == m.Card.topic_id)
        .where(m.Card.user_id == user.id, m.Topic.course_id == topic.course_id)
    ).all()
    return {
        "topicId": topic.id,
        "topic": topic.name,
        "questions": quiz_from_cards([tuple(c) for c in cards], list(pool), n=max(1, min(n, 25))),
    }


@router.post("/quiz/attempts", status_code=201)
def save_attempt(body: AttemptIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    owned(db, m.Topic, body.topic_id, user, "Topic")
    db.add(m.QuizAttempt(id=new_id(), user_id=user.id, topic_id=body.topic_id, correct=body.correct, total=body.total))
    db.commit()
    return {"ok": True}


# ---------- exams & plan ----------


@router.get("/exams")
def list_exams(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.scalars(select(m.Exam).where(m.Exam.user_id == user.id).order_by(m.Exam.date))
    return [{"id": e.id, "courseId": e.course_id, "title": e.title, "date": e.date} for e in rows]


@router.post("/exams", status_code=201)
def create_exam(body: ExamIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    owned(db, m.Course, body.course_id, user, "Course")
    if body.date < today().isoformat():
        raise ApiError(422, "invalid", "That date has already passed.")
    e = m.Exam(id=new_id(), user_id=user.id, course_id=body.course_id, title=body.title, date=body.date)
    db.add(e)
    db.commit()
    return {"id": e.id, "courseId": e.course_id, "title": e.title, "date": e.date}


@router.delete("/exams/{exam_id}", status_code=204)
def delete_exam(exam_id: Id, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> Response:
    db.delete(owned(db, m.Exam, exam_id, user, "Exam"))
    db.commit()
    return Response(status_code=204)


@router.get("/plan")
def study_plan(days: int = 21, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    stats = {s["topicId"]: s for s in topic_stats(db, user.id)}
    courses = {c.id: c for c in db.scalars(select(m.Course).where(m.Course.user_id == user.id))}
    topics = db.scalars(select(m.Topic).where(m.Topic.user_id == user.id)).all()
    infos = []
    for e in db.scalars(select(m.Exam).where(m.Exam.user_id == user.id)):
        c = courses.get(e.course_id)
        if not c:
            continue
        ts = [TopicInfo(t.id, t.name, stats.get(t.id, {}).get("weakness", 0.5)) for t in topics if t.course_id == c.id]
        infos.append(CourseInfo(c.id, c.name, e.date, ts))
    t = today()
    blocks = [
        b for b in plan(infos, user.availability, t) if b.date < (t + timedelta(days=max(1, min(days, 90)))).isoformat()
    ]
    names = {x.id: x.name for x in topics}
    return {
        "blocks": [
            {
                "date": b.date,
                "courseId": b.course_id,
                "course": courses[b.course_id].name,
                "color": courses[b.course_id].color,
                "topicId": b.topic_id,
                "topic": names.get(b.topic_id or "", "Mixed review"),
                "minutes": b.minutes,
                "kind": b.kind,
            }
            for b in blocks
        ]
    }


# ---------- focus, insights, today ----------


@router.post("/focus", status_code=201)
def log_focus(body: FocusIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    if body.topic_id:
        owned(db, m.Topic, body.topic_id, user, "Topic")
    db.add(m.FocusSession(id=new_id(), user_id=user.id, topic_id=body.topic_id, minutes=body.minutes))
    db.commit()
    return {"ok": True}


@router.get("/insights")
def insights(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return {"topics": topic_stats(db, user.id)}


@router.get("/today")
def today_view(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    t = today()
    due = (
        db.scalar(
            select(func.count()).select_from(m.Card).where(m.Card.user_id == user.id, m.Card.due <= t.isoformat())
        )
        or 0
    )
    start = datetime.combine(t, datetime.min.time()).astimezone(UTC)
    focus = (
        db.scalar(
            select(func.coalesce(func.sum(m.FocusSession.minutes), 0)).where(
                m.FocusSession.user_id == user.id, m.FocusSession.at >= start
            )
        )
        or 0
    )
    reviewed = (
        db.scalar(
            select(func.count()).select_from(m.Card).where(m.Card.user_id == user.id, m.Card.last_reviewed >= start)
        )
        or 0
    )
    week = []
    for i in range(6, -1, -1):
        d = t - timedelta(days=i)
        s = datetime.combine(d, datetime.min.time()).astimezone(UTC)
        e = s + timedelta(days=1)
        mins = (
            db.scalar(
                select(func.coalesce(func.sum(m.FocusSession.minutes), 0)).where(
                    m.FocusSession.user_id == user.id, m.FocusSession.at >= s, m.FocusSession.at < e
                )
            )
            or 0
        )
        week.append({"date": d.isoformat(), "minutes": int(mins)})
    exams = db.scalars(
        select(m.Exam).where(m.Exam.user_id == user.id, m.Exam.date >= t.isoformat()).order_by(m.Exam.date).limit(3)
    )
    plan_today = [b for b in study_plan(days=1, user=user, db=db)["blocks"] if b["date"] == t.isoformat()]
    return {
        "due": due,
        "reviewedToday": reviewed,
        "dailyGoal": user.daily_goal,
        "focusMinutes": int(focus),
        "week": week,
        "exams": [
            {
                "id": e.id,
                "courseId": e.course_id,
                "title": e.title,
                "date": e.date,
                "daysLeft": (date.fromisoformat(e.date) - t).days,
            }
            for e in exams
        ],
        "plan": plan_today,
    }
