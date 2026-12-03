import textwrap

from .conftest import csrf, login

PDF_TEXT = (
    "Encapsulation is the bundling of data with the methods that operate on that data. "
    "Inheritance is a mechanism where a new class takes on the properties of an existing class. "
    "Polymorphism refers to the ability of different classes to respond to the same message in their own way. "
    "Abstraction means showing only the essential features of an object and hiding the details. "
    "A constructor is a special method that runs when a new object is created. "
) * 2


def _pdf_bytes(text: str) -> bytes:
    """A minimal one-page PDF with the given text (no extra libraries)."""
    lines = textwrap.wrap(text, 90)
    stream = (
        "BT /F1 9 Tf 40 800 Td 11 TL " + " ".join(f"({ln.replace('(', '').replace(')', '')}) '" for ln in lines) + " ET"
    )
    objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(stream)} >>\nstream\n{stream}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for i, o in enumerate(objs, 1):
        offsets.append(len(out))
        out += f"{i} 0 obj\n{o}\nendobj\n".encode()
    xref = len(out)
    out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
    out += b"".join(f"{o:010d} 00000 n \n".encode() for o in offsets)
    out += f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF".encode()
    return out


def test_requires_login(client):
    assert client.get("/api/v1/courses").status_code == 401


def test_today_and_courses(client):
    login(client)
    today = client.get("/api/v1/today").json()
    assert today["due"] > 0 and len(today["exams"]) == 2
    courses = client.get("/api/v1/courses").json()
    assert {c["name"] for c in courses} == {"Data Structures & Algorithms", "Database Systems"}


def test_review_moves_card_forward(client):
    login(client)
    due = client.get("/api/v1/review/due").json()
    card = due["cards"][0]
    r = client.post(f"/api/v1/cards/{card['id']}/review", json={"grade": "good"}, headers=csrf(client))
    assert r.status_code == 200
    assert r.json()["due"] > card["due"]


def test_review_can_focus_on_one_topic(client):
    login(client)
    every = client.get("/api/v1/review/due").json()
    topics = {c["topicId"] for c in every["cards"]}
    assert len(topics) > 1
    one = sorted(topics)[0]
    focused = client.get("/api/v1/review/due", params={"topicId": one}).json()
    assert focused["cards"] and all(c["topicId"] == one for c in focused["cards"])
    assert focused["total"] < every["total"]


def test_upload_pdf_makes_cards(client):
    login(client)
    files = {"file": ("oop-notes.pdf", _pdf_bytes(PDF_TEXT), "application/pdf")}
    r = client.post("/api/v1/documents", data={"courseId": "c-dsa"}, files=files, headers=csrf(client))
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["generator"] == "offline" and body["cards"] >= 3 and body["topic"] == "oop-notes"


def test_upload_rejects_non_pdf(client):
    login(client)
    files = {"file": ("evil.pdf", b"<script>alert(1)</script>", "application/pdf")}
    r = client.post("/api/v1/documents", data={"courseId": "c-dsa"}, files=files, headers=csrf(client))
    assert r.status_code == 415


def test_cannot_touch_other_users_cards(client):
    client.post(
        "/api/v1/auth/register",
        json={"name": "Other Student", "email": "other@example.com", "password": "another-password-1"},
    )
    assert client.get("/api/v1/cards", params={"topicId": "t-trees"}).status_code == 404
    r = client.post("/api/v1/cards/t-trees-0/review", json={"grade": "easy"}, headers=csrf(client))
    assert r.status_code == 404


def test_quiz_and_insights(client):
    login(client)
    q = client.get("/api/v1/quiz", params={"topicId": "t-graphs"}).json()
    assert len(q["questions"]) == 5
    r = client.post(
        "/api/v1/quiz/attempts", json={"topicId": "t-graphs", "correct": 5, "total": 5}, headers=csrf(client)
    )
    assert r.status_code == 201
    bad = client.post(
        "/api/v1/quiz/attempts", json={"topicId": "t-graphs", "correct": 6, "total": 5}, headers=csrf(client)
    )
    assert bad.status_code == 422
    stats = client.get("/api/v1/insights").json()["topics"]
    assert stats[0]["weakness"] >= stats[-1]["weakness"]


def test_plan_has_blocks(client):
    login(client)
    blocks = client.get("/api/v1/plan").json()["blocks"]
    assert blocks and all(b["minutes"] >= 20 for b in blocks)
