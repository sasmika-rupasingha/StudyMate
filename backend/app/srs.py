"""Spaced repetition (SM-2, as used by Anki and SuperMemo), with four answer buttons."""

from dataclasses import dataclass
from datetime import date, timedelta

# Button -> SM-2 quality (0-5)
GRADES = {"again": 1, "hard": 3, "good": 4, "easy": 5}
MIN_EASE = 1.3


@dataclass
class Schedule:
    ease: float
    interval: int
    reps: int
    lapses: int
    due: str


def review(ease: float, interval: int, reps: int, lapses: int, grade: str, today: date) -> Schedule:
    q = GRADES[grade]
    if q < 3:
        # Forgotten: start again tomorrow and make the card a little harder.
        reps, interval, lapses = 0, 1, lapses + 1
    else:
        reps += 1
        if reps == 1:
            interval = 1
        elif reps == 2:
            interval = 6
        else:
            interval = max(1, round(interval * ease))
        if grade == "easy":
            interval = max(interval + 1, round(interval * 1.3))
    ease = max(MIN_EASE, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))
    return Schedule(
        ease=round(ease, 2),
        interval=interval,
        reps=reps,
        lapses=lapses,
        due=(today + timedelta(days=interval)).isoformat(),
    )


def preview(ease: float, interval: int, reps: int, lapses: int, today: date) -> dict[str, int]:
    """Days until the next review for each button (shown under the buttons)."""
    return {g: review(ease, interval, reps, lapses, g, today).interval for g in GRADES}
