from datetime import date

from app.generate import offline_cards, quiz_from_cards
from app.planner import CourseInfo, TopicInfo, plan
from app.srs import preview, review

TODAY = date(2026, 11, 30)  # a Monday


def test_sm2_first_reviews():
    s = review(2.5, 0, 0, 0, "good", TODAY)
    assert (s.interval, s.reps, s.due) == (1, 1, "2026-12-01")
    s = review(s.ease, s.interval, s.reps, s.lapses, "good", TODAY)
    assert s.interval == 6
    s = review(s.ease, s.interval, s.reps, s.lapses, "good", TODAY)
    assert s.interval == round(6 * s.ease) or s.interval == 15


def test_sm2_again_resets_and_lowers_ease():
    s = review(2.5, 20, 5, 0, "again", TODAY)
    assert (s.interval, s.reps, s.lapses) == (1, 0, 1)
    assert s.ease < 2.5
    assert review(1.3, 1, 0, 3, "again", TODAY).ease == 1.3  # never below the minimum


def test_easy_is_longer_than_good():
    p = preview(2.5, 6, 2, 0, TODAY)
    assert p["again"] < p["hard"] <= p["good"] < p["easy"]


def test_planner_prioritises_closer_and_weaker():
    a = CourseInfo("a", "Soon", "2026-12-04", [TopicInfo("a1", "weak", 0.9), TopicInfo("a2", "strong", 0.1)])
    b = CourseInfo("b", "Later", "2026-12-20", [TopicInfo("b1", "mid", 0.5)])
    blocks = plan([a, b], {str(d): 100 for d in range(7)}, TODAY)
    first_day = [x for x in blocks if x.date == "2026-11-30"]
    assert first_day[0].course_id == "a" and first_day[0].topic_id == "a1"
    assert sum(x.minutes for x in first_day) == 100
    eve = [x for x in blocks if x.date == "2026-12-03"]
    assert [x.course_id for x in eve] == ["a"] and eve[0].kind == "review"
    assert not [x for x in blocks if x.date > "2026-12-19"]


def test_planner_respects_days_off():
    a = CourseInfo("a", "A", "2026-12-10", [TopicInfo("a1", "t", 0.5)])
    avail = {str(d): 0 for d in range(7)}
    avail["2"] = 60  # Tuesdays only
    blocks = plan([a], avail, TODAY)
    assert {date.fromisoformat(x.date).weekday() for x in blocks} == {1}


def test_offline_cards_find_definitions():
    text = (
        "A stack is a collection where the last item added is the first one removed. "
        "Queues are collections where items leave in the same order they arrived. "
        "Recursion refers to a function calling itself to solve a smaller version of the problem. "
        "This sentence has nothing to define here at all."
    )
    cards = offline_cards(text)
    fronts = [c.front for c in cards]
    assert "What is A stack?" in fronts
    assert "What are Queues?" in fronts
    assert any("Recursion" in f for f in fronts)


def test_quiz_has_correct_answer_among_options():
    cards = [(str(i), f"Q{i}", f"A{i}") for i in range(6)]
    qs = quiz_from_cards(cards, [c[2] for c in cards], n=5, seed=1)
    assert len(qs) == 5
    for q in qs:
        assert len(q["options"]) == 4
        assert q["options"][q["answer"]] == f"A{q['cardId']}"
