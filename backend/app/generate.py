"""
Turning lecture text into flashcards and quiz questions.

Provider switch: Gemini when STUDYMATE_GEMINI_API_KEY is set (or STUDYMATE_AI_PROVIDER=gemini),
otherwise an offline card maker that finds definitions ("X is ...", "X refers to ...") and key
terms. The app works fully without a key.
"""

import json
import logging
import random
import re
from dataclasses import dataclass

import httpx

from .config import get_settings

log = logging.getLogger("studymate.ai")

MAX_CARDS = 30
MAX_TEXT = 60_000  # characters sent to the model


@dataclass
class DraftCard:
    front: str
    back: str


def provider() -> str:
    s = get_settings()
    if s.ai_provider == "offline":
        return "offline"
    if s.ai_provider == "gemini" or s.gemini_api_key:
        return "gemini" if s.gemini_api_key else "offline"
    return "offline"


# ---------- offline ----------

_DEF = re.compile(
    r"^(?P<term>[A-Z][\w\s\-()/]{1,60}?)\s+(?:is|are|refers to|means|is defined as|is called|describes)\s+(?P<rest>.{12,320})$"
)


def _sentences(text: str) -> list[str]:
    text = re.sub(r"\s+", " ", text)
    parts = re.split(r"(?<=[.!?])\s+(?=[A-Z])", text)
    return [p.strip() for p in parts if 20 <= len(p.strip()) <= 360]


def offline_cards(text: str, limit: int = MAX_CARDS) -> list[DraftCard]:
    cards: list[DraftCard] = []
    seen: set[str] = set()
    for s in _sentences(text):
        m = _DEF.match(s)
        if not m:
            continue
        term = m.group("term").strip(" -")
        key = term.lower()
        if key in seen or len(term.split()) > 7:
            continue
        seen.add(key)
        verb = "are" if term.lower().endswith("s") and not term.lower().endswith("ss") else "is"
        cards.append(DraftCard(front=f"What {verb} {term}?", back=s))
        if len(cards) >= limit:
            break
    if len(cards) < 5:
        # Fall back to fill-in-the-blank on long sentences with a capitalised key term.
        for s in _sentences(text):
            words = [w.strip(",;:()") for w in s.split()]
            terms = [w for w in words[1:] if len(w) > 5 and w[:1].isupper()]
            if not terms or s in {c.back for c in cards}:
                continue
            term = max(terms, key=len)
            cards.append(DraftCard(front=s.replace(term, "_____", 1), back=term))
            if len(cards) >= limit:
                break
    return cards


# ---------- Gemini ----------

_PROMPT = """You write study flashcards for a university student.
From the lecture notes below, write up to {n} flashcards that test understanding, not trivia.
Each card: a short question on the front, a complete but brief answer on the back (max 2 sentences).
Use only facts from the notes. Reply with JSON only: [{{"front": "...", "back": "..."}}, ...]

NOTES:
{text}"""


def gemini_cards(text: str, limit: int = MAX_CARDS) -> list[DraftCard]:
    s = get_settings()
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{s.gemini_model}:generateContent"
    body = {
        "contents": [{"parts": [{"text": _PROMPT.format(n=limit, text=text[:MAX_TEXT])}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.3},
    }
    # The key goes in a header, never in the URL (URLs end up in logs).
    r = httpx.post(url, json=body, headers={"x-goog-api-key": s.gemini_api_key}, timeout=60)
    r.raise_for_status()
    raw = r.json()["candidates"][0]["content"]["parts"][0]["text"]
    items = json.loads(raw)
    out = []
    for it in items[:limit]:
        front, back = str(it.get("front", "")).strip(), str(it.get("back", "")).strip()
        if front and back:
            out.append(DraftCard(front=front[:500], back=back[:1000]))
    return out


def make_cards(text: str) -> tuple[list[DraftCard], str]:
    """Returns (cards, generator used). Falls back to offline if Gemini fails."""
    if provider() == "gemini":
        try:
            cards = gemini_cards(text)
            if cards:
                return cards, "gemini"
        except (httpx.HTTPError, KeyError, IndexError, ValueError) as exc:
            log.warning("Gemini card generation failed, using offline maker: %s", type(exc).__name__)
    return offline_cards(text), "offline"


# ---------- quiz ----------


def quiz_from_cards(
    cards: list[tuple[str, str, str]], pool: list[str], n: int = 10, seed: int | None = None
) -> list[dict]:
    """cards: (id, front, back). Multiple choice with 3 wrong answers taken from other cards' backs."""
    rnd = random.Random(seed)  # noqa: S311 - not security related
    picked = rnd.sample(cards, min(n, len(cards)))
    questions = []
    for cid, front, back in picked:
        wrong = [b for b in pool if b != back]
        options = rnd.sample(wrong, min(3, len(wrong))) + [back]
        rnd.shuffle(options)
        questions.append({"cardId": cid, "question": front, "options": options, "answer": options.index(back)})
    return questions
