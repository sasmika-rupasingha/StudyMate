"""Weak-topic radar: how well each topic is known, from quiz results and flashcard lapses."""

from collections import defaultdict
from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m

HALF_LIFE_DAYS = 14  # recent quizzes count more


def topic_stats(db: Session, user_id: str) -> list[dict]:
    topics = db.scalars(select(m.Topic).where(m.Topic.user_id == user_id)).all()
    courses = {c.id: c for c in db.scalars(select(m.Course).where(m.Course.user_id == user_id))}
    now = datetime.now(UTC)

    quiz = defaultdict(lambda: [0.0, 0.0, 0])  # weighted correct, weighted total, attempts
    for a in db.scalars(select(m.QuizAttempt).where(m.QuizAttempt.user_id == user_id)):
        at = a.at if a.at.tzinfo else a.at.replace(tzinfo=UTC)
        w = 0.5 ** ((now - at).days / HALF_LIFE_DAYS)
        q = quiz[a.topic_id]
        q[0] += a.correct * w
        q[1] += a.total * w
        q[2] += 1

    cards = defaultdict(lambda: [0, 0, 0])  # count, lapses, reviewed
    for c in db.scalars(select(m.Card).where(m.Card.user_id == user_id)):
        x = cards[c.topic_id]
        x[0] += 1
        x[1] += c.lapses
        x[2] += 1 if c.reps or c.lapses else 0

    out = []
    for t in topics:
        wc, wt, attempts = quiz[t.id]
        count, lapses, reviewed = cards[t.id]
        accuracy = wc / wt if wt else None
        lapse_rate = lapses / max(1, reviewed) if reviewed else None
        # Unknown topics sit in the middle so they get planned too.
        parts = []
        if accuracy is not None:
            parts.append((1 - accuracy, 0.7))
        if lapse_rate is not None:
            parts.append((min(1.0, lapse_rate / 2), 0.3))
        weakness = sum(v * w for v, w in parts) / sum(w for _, w in parts) if parts else 0.5
        course = courses.get(t.course_id)
        out.append(
            {
                "topicId": t.id,
                "topic": t.name,
                "courseId": t.course_id,
                "course": course.name if course else "",
                "color": course.color if course else "#2F4BC7",
                "accuracy": round(accuracy, 3) if accuracy is not None else None,
                "quizzes": attempts,
                "cards": count,
                "lapses": lapses,
                "weakness": round(weakness, 3),
                "known": accuracy is not None or reviewed > 0,
            }
        )
    return sorted(out, key=lambda r: -r["weakness"])
