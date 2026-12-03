"""
Exam countdown planner.

Given exams, each course's topics with a weakness score (0 = strong, 1 = weak) and the minutes the
student has free on each weekday, fill the days from today until each exam with study blocks:

* Courses whose exam is closer get more of each day (priority = (1 + weakness) / days left).
* Inside a course, the weakest topics come first, then the rest in turn.
* The day before an exam is a mixed review of that course only.
* Blocks are 50 minutes (or whatever is left of the day, if at least 20).
"""

from dataclasses import dataclass, field
from datetime import date, timedelta

BLOCK = 50
MIN_BLOCK = 20


@dataclass
class TopicInfo:
    id: str
    name: str
    weakness: float  # 0..1


@dataclass
class CourseInfo:
    id: str
    name: str
    exam_date: str
    topics: list[TopicInfo] = field(default_factory=list)


@dataclass
class Block:
    date: str
    course_id: str
    topic_id: str | None
    minutes: int
    kind: str  # learn | review


# Same cut-off as the "Practise" label on the weak-topic page (frontend/src/pages/Insights.tsx).
PRACTISE_FROM = 0.35


def _weakness(c: CourseInfo) -> float:
    return sum(t.weakness for t in c.topics) / len(c.topics) if c.topics else 0.5


def plan(courses: list[CourseInfo], availability: dict[str, int], today: date, horizon_days: int = 60) -> list[Block]:
    upcoming = [c for c in courses if date.fromisoformat(c.exam_date) >= today]
    if not upcoming:
        return []
    last = min(max(date.fromisoformat(c.exam_date) for c in upcoming), today + timedelta(days=horizon_days))
    # Rotation pointer per course so topics take turns.
    order = {c.id: sorted(c.topics, key=lambda t: -t.weakness) for c in upcoming}
    turn = {c.id: 0 for c in upcoming}
    blocks: list[Block] = []

    day = today
    while day <= last:
        free = int(availability.get(str((day.weekday() + 1) % 7), 0))
        active = [c for c in upcoming if date.fromisoformat(c.exam_date) > day]
        eve = [c for c in upcoming if date.fromisoformat(c.exam_date) - day == timedelta(days=1)]
        if free >= MIN_BLOCK and (active or eve):
            if eve:
                # Day before an exam: everything goes to that course's mixed review.
                share = free // len(eve)
                for c in eve:
                    if share >= MIN_BLOCK:
                        blocks.append(Block(day.isoformat(), c.id, None, share, "review"))
            else:
                weights = {
                    c.id: (1 + _weakness(c)) / max(1, (date.fromisoformat(c.exam_date) - day).days) for c in active
                }
                left = free
                while left >= MIN_BLOCK:
                    # Give the next block to the course with the highest remaining weight.
                    best = max(active, key=lambda c: weights[c.id])
                    minutes = BLOCK if left >= BLOCK + MIN_BLOCK or left == BLOCK else left
                    topics = order[best.id]
                    topic = topics[turn[best.id] % len(topics)] if topics else None
                    turn[best.id] += 1
                    kind = "learn" if topic and topic.weakness >= PRACTISE_FROM else "review"
                    blocks.append(Block(day.isoformat(), best.id, topic.id if topic else None, minutes, kind))
                    weights[best.id] /= 2  # spread the day across courses
                    left -= minutes
        day += timedelta(days=1)
    return blocks
