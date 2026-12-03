from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, StringConstraints, field_validator
from pydantic.alias_generators import to_camel

Id = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_-]{1,40}$")]
Date = Annotated[str, StringConstraints(pattern=r"^\d{4}-\d{2}-\d{2}$")]
Color = Annotated[str, StringConstraints(pattern=r"^#[0-9A-Fa-f]{6}$")]


class Camel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, str_strip_whitespace=True)


class RegisterIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=10, max_length=200)


class LoginIn(Camel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=200)


class CourseIn(Camel):
    name: str = Field(min_length=1, max_length=120)
    code: str = Field(default="", max_length=20)
    color: Color = "#2F4BC7"


class TopicIn(Camel):
    course_id: Id
    name: str = Field(min_length=1, max_length=160)


class CardIn(Camel):
    topic_id: Id
    front: str = Field(min_length=1, max_length=500)
    back: str = Field(min_length=1, max_length=1000)


class CardEdit(Camel):
    front: str = Field(min_length=1, max_length=500)
    back: str = Field(min_length=1, max_length=1000)


class ReviewIn(Camel):
    grade: Literal["again", "hard", "good", "easy"]


class AttemptIn(Camel):
    topic_id: Id
    total: int = Field(ge=1, le=100)  # declared before `correct` so the check below can see it
    correct: int = Field(ge=0, le=100)

    @field_validator("correct")
    @classmethod
    def not_more_than_total(cls, v: int, info) -> int:
        total = info.data.get("total")
        if total is not None and v > total:
            raise ValueError("Correct answers can't exceed the total.")
        return v


class ExamIn(Camel):
    course_id: Id
    title: str = Field(min_length=1, max_length=160)
    date: Date


class FocusIn(Camel):
    topic_id: Id | None = None
    minutes: int = Field(ge=1, le=240)


class SettingsIn(Camel):
    availability: dict[Literal["0", "1", "2", "3", "4", "5", "6"], int]
    daily_goal: int = Field(ge=5, le=500)

    @field_validator("availability")
    @classmethod
    def minutes_ok(cls, v: dict[str, int]) -> dict[str, int]:
        if any(m < 0 or m > 960 for m in v.values()):
            raise ValueError("Minutes per day must be between 0 and 960.")
        return {str(d): int(v.get(str(d), 0)) for d in range(7)}
