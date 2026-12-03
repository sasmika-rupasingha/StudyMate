# StudyMate

**Learn from your own notes.** Upload a lecture PDF and StudyMate turns it into flashcards and a quiz, brings each card back just before you'd forget it, and plans every day up to your exams, with more time for the topics you're weakest at.

> Screenshots: add `docs/screenshots/*.png` after the first run.

## Features

- **PDF to flashcards.** Upload lecture notes (up to 10 MB). With a free Gemini key the cards are written by AI; without one, an offline card maker finds definitions and key terms. Every card can be edited.
- **Spaced repetition (SM-2).** Again / Hard / Good / Easy, with the next interval shown on each button. Keyboard: Space to flip, 1–4 to answer.
- **Quizzes.** Multiple choice from your own cards, with plausible wrong answers from the same course.
- **Exam countdown planner.** Add exam dates and your free minutes per weekday; StudyMate fills each day with 50-minute blocks. Closer exams and weaker topics get more time, and the day before an exam is a mixed review.
- **Weak-topic radar.** Strength per topic from recent quiz scores and forgotten cards, weakest first.
- **Focus timer.** 25 or 50 minutes, logged per topic; a weekly focus chart on the Today page.

## Stack

| Part | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, shared UI kit (`frontend/src/ui`) |
| Backend | FastAPI, SQLAlchemy 2, PostgreSQL 16, Alembic, pypdf |
| AI | Gemini (optional, behind a provider switch) |
| Tests | pytest (SM-2, planner, card maker, API), Vitest |
| Infra | Docker Compose, GitHub Actions, Dependabot |

## Run it (Windows, PowerShell)

Needs Node 22+, Python 3.12+ and Docker Desktop.

```powershell
cd D:\01_Projects\Web\StudyMate
copy .env.example .env
docker compose up -d --build                     # PostgreSQL + API on http://localhost:8001
docker compose exec api python -m app.seed       # demo student

cd frontend
npm install
npm run dev                                       # http://localhost:5174
```

**Demo login:** press "Try the demo student account" (`demo@studymate.demo` / `studymate-demo-2026`).

To use AI cards, put a free key from Google AI Studio in `.env` as `STUDYMATE_GEMINI_API_KEY` and restart the API.

| Command | Where | What it does |
|---|---|---|
| `npm test` / `npm run build` | `frontend` | Unit tests / type check and production build |
| `pip install -e ".[dev]"` then `pytest -q` | `backend` | API and logic tests (SQLite, no Docker needed) |
| `ruff check .` | `backend` | Lint |

## Security

- argon2id passwords; httpOnly SameSite=Strict session cookies stored as SHA-256; CSRF token on every change; rate limits on sign-in, sign-up and uploads.
- Every row has an owner and every query checks it; another user's ids return 404.
- Uploads: size limit, PDF signature checked (not just the file name), encrypted PDFs refused, stored under random names outside anything served.
- The Gemini key is sent in a header, never in a URL, and only the extracted text is sent.
- Security headers, explicit CORS allowlist, and production refuses to start with unsafe settings.

## How the planner works

For each day from today to the last exam: take the minutes free that weekday; give the day before an exam to that course's mixed review; otherwise hand out 50-minute blocks, each to the course with the highest `(1 + weakness) / days left`, halving that course's weight after each block so a day mixes courses. Inside a course, topics take turns weakest first. See `backend/app/planner.py` and its tests.
