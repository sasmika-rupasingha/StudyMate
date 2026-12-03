"""
Demo student with two courses, cards, quiz history and exams.

    python -m app.seed            # adds the demo account if missing
    python -m app.seed --reset    # recreates it

Demo login: demo@studymate.demo / studymate-demo-2026
"""

import sys
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import delete
from sqlalchemy.orm import Session

from . import models as m
from .db import configure, engine, get_db
from .security import hash_password

DEMO_EMAIL = "demo@studymate.demo"
DEMO_PASSWORD = "studymate-demo-2026"  # noqa: S105 - public demo account
UID = "demo-student"

COURSES = {
    "c-dsa": (
        "Data Structures & Algorithms",
        "IT2070",
        "#2F4BC7",
        {
            "t-trees": (
                "Trees and BSTs",
                [
                    (
                        "What is a binary search tree?",
                        "A binary tree where every left subtree holds smaller keys and every right subtree holds larger keys.",
                    ),
                    (
                        "What is the height of a balanced BST with n nodes?",
                        "About log2(n), which keeps search, insert and delete at O(log n).",
                    ),
                    ("What does an in-order traversal of a BST produce?", "The keys in sorted (ascending) order."),
                    (
                        "What is an AVL tree?",
                        "A self-balancing BST where the heights of the two child subtrees differ by at most one.",
                    ),
                    (
                        "What is a tree rotation?",
                        "A local restructuring that changes the shape of a BST without breaking its ordering.",
                    ),
                ],
            ),
            "t-graphs": (
                "Graphs",
                [
                    (
                        "What is BFS?",
                        "Breadth-first search: visits nodes level by level using a queue; finds shortest paths in unweighted graphs.",
                    ),
                    (
                        "What is DFS?",
                        "Depth-first search: follows one branch as far as possible before backtracking, using a stack or recursion.",
                    ),
                    (
                        "What does Dijkstra's algorithm find?",
                        "The shortest paths from one source to all nodes in a graph with non-negative edge weights.",
                    ),
                    (
                        "What is a topological sort?",
                        "A linear ordering of a DAG's nodes so that every edge goes from earlier to later.",
                    ),
                    (
                        "What is a minimum spanning tree?",
                        "A subset of edges connecting all nodes with the smallest total weight and no cycles.",
                    ),
                ],
            ),
            "t-sorting": (
                "Sorting",
                [
                    ("What is the average complexity of quicksort?", "O(n log n), with O(n^2) in the worst case."),
                    (
                        "Why is merge sort stable?",
                        "Equal elements keep their original order because merging takes from the left half first.",
                    ),
                    ("What is heap sort's complexity?", "O(n log n) in all cases, sorting in place."),
                    (
                        "When is insertion sort a good choice?",
                        "For small or nearly sorted arrays, where it runs close to O(n).",
                    ),
                ],
            ),
        },
    ),
    "c-db": (
        "Database Systems",
        "IT2040",
        "#2E7D6B",
        {
            "t-norm": (
                "Normalisation",
                [
                    ("What is 1NF?", "Every column holds atomic values and there are no repeating groups."),
                    ("What is 2NF?", "1NF plus no partial dependency of a non-key column on part of a composite key."),
                    ("What is 3NF?", "2NF plus no transitive dependency: non-key columns depend only on the key."),
                    ("What is BCNF?", "Every determinant is a candidate key."),
                ],
            ),
            "t-sql": (
                "SQL joins",
                [
                    ("What does an INNER JOIN return?", "Only rows with matching values in both tables."),
                    (
                        "What does a LEFT JOIN return?",
                        "All rows from the left table, with matching right rows or NULLs.",
                    ),
                    (
                        "What is a primary key?",
                        "A column or set of columns that uniquely identifies each row and cannot be NULL.",
                    ),
                    (
                        "What is a foreign key?",
                        "A column that references a primary key in another table to enforce referential integrity.",
                    ),
                ],
            ),
        },
    ),
}


def seed(db: Session, reset: bool = False) -> None:
    if db.get(m.User, UID):
        if not reset:
            print("Demo account already exists. Use --reset to recreate it.")
            return
        for model in (m.FocusSession, m.QuizAttempt, m.Card, m.Exam, m.Document, m.Topic, m.Course, m.AuthSession):
            db.execute(delete(model).where(model.user_id == UID))
        db.execute(delete(m.User).where(m.User.id == UID))
        db.commit()

    today = date.today()
    db.add(
        m.User(
            id=UID,
            email=DEMO_EMAIL,
            password_hash=hash_password(DEMO_PASSWORD),
            name="Nimesha Perera",
            first="Nimesha",
            availability=dict(m.DEFAULT_AVAILABILITY),
            daily_goal=30,
        )
    )
    db.flush()
    i = 0
    for cid, (name, code, color, topics) in COURSES.items():
        db.add(m.Course(id=cid, user_id=UID, name=name, code=code, color=color))
        db.flush()
        for tid, (tname, cards) in topics.items():
            db.add(m.Topic(id=tid, user_id=UID, course_id=cid, name=tname))
            db.flush()
            for j, (front, back) in enumerate(cards):
                i += 1
                # A mix of new, due and later cards so every screen has something to show.
                reps = i % 4
                due = today + timedelta(days=(i % 5) - 2)
                db.add(
                    m.Card(
                        id=f"{tid}-{j}",
                        user_id=UID,
                        topic_id=tid,
                        front=front,
                        back=back,
                        source="manual",
                        reps=reps,
                        interval=max(1, reps * 3),
                        lapses=1 if tid in ("t-graphs", "t-norm") and j % 2 == 0 else 0,
                        due=due.isoformat(),
                    )
                )
    now = datetime.now(UTC)
    for k, (tid, correct, total, days) in enumerate(
        [
            ("t-trees", 8, 10, 2),
            ("t-graphs", 4, 10, 1),
            ("t-sorting", 9, 10, 5),
            ("t-norm", 5, 10, 3),
            ("t-sql", 7, 10, 6),
        ]
    ):
        db.add(
            m.QuizAttempt(
                id=f"qa-{k}", user_id=UID, topic_id=tid, correct=correct, total=total, at=now - timedelta(days=days)
            )
        )
    db.add_all(
        [
            m.Exam(
                id="e-dsa",
                user_id=UID,
                course_id="c-dsa",
                title="DSA mid-term",
                date=(today + timedelta(days=12)).isoformat(),
            ),
            m.Exam(
                id="e-db",
                user_id=UID,
                course_id="c-db",
                title="Database Systems final",
                date=(today + timedelta(days=26)).isoformat(),
            ),
        ]
    )
    for k, (days, mins, tid) in enumerate(
        [(1, 50, "t-graphs"), (2, 25, "t-trees"), (3, 50, "t-norm"), (5, 75, "t-sql"), (6, 25, None)]
    ):
        db.add(m.FocusSession(id=f"fs-{k}", user_id=UID, topic_id=tid, minutes=mins, at=now - timedelta(days=days)))
    db.commit()
    print(f"Demo account ready. Sign in as {DEMO_EMAIL} / {DEMO_PASSWORD}")


def main() -> None:
    configure()
    m.Base.metadata.create_all(engine())
    db = next(get_db())
    try:
        seed(db, reset="--reset" in sys.argv)
    finally:
        db.close()


if __name__ == "__main__":
    main()
