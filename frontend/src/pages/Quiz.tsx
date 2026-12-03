import { useState } from "react";
import type { QuizQuestion } from "../api/types";
import { Icon, PageHeader } from "../ui";
import { ApiError, api } from "../api/client";
import { useApp } from "../state";
import { Empty, Ring } from "../components/art";

interface QuizData {
  topicId: string;
  topic: string;
  questions: QuizQuestion[];
}

export function Quiz() {
  const { courses, run, toast } = useApp();
  const [topicId, setTopicId] = useState("");
  const [quiz, setQuiz] = useState<QuizData | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [loading, setLoading] = useState(false);

  const start = async () => {
    if (!topicId) return;
    setLoading(true);
    try {
      setQuiz(await api<QuizData>("GET", `/quiz?topicId=${encodeURIComponent(topicId)}&n=10`));
      setI(0);
      setPicked(null);
      setScore(0);
    } catch (e) {
      toast((e as ApiError).message, { tone: "warn" });
    } finally {
      setLoading(false);
    }
  };

  const q = quiz?.questions[i];
  const finished = quiz && i >= quiz.questions.length;

  const choose = (n: number) => {
    if (picked !== null || !q) return;
    setPicked(n);
    if (n === q.answer) setScore((s) => s + 1);
  };

  const next = () => {
    if (!quiz) return;
    const last = i + 1 >= quiz.questions.length;
    setI(i + 1);
    setPicked(null);
    if (last) run(() => api("POST", "/quiz/attempts", { topicId: quiz.topicId, correct: score, total: quiz.questions.length }));
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Test yourself" title="Quiz" intro="Multiple choice from your own cards. Results feed the weak-topic radar and your study plan." />

      {!quiz || finished ? (
        <section className="band quizstart">
          {finished && quiz && (
            <div className="quizresult">
              <Ring value={score / quiz.questions.length} size={130} label={<strong>{Math.round((score / quiz.questions.length) * 100)}%</strong>} />
              <div>
                <h2 className="h2">
                  {score} of {quiz.questions.length} right
                </h2>
                <p className="muted">{score / quiz.questions.length >= 0.8 ? "Strong. This topic will get less time in your plan." : "This topic now gets more time in your plan."}</p>
              </div>
            </div>
          )}
          {courses.every((c) => c.topics.length === 0) ? (
            <Empty title="No topics yet" action={<a href="#library" className="btn btn--primary">Go to the Library</a>}>
              Add a topic with at least 4 cards to make a quiz.
            </Empty>
          ) : (
            <div className="quizpick">
              <label className="field__label" htmlFor="quiz-topic">
                {finished ? "Another topic?" : "Choose a topic"}
              </label>
              <div className="toolbar">
                <select id="quiz-topic" className="input" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                  <option value="">Select…</option>
                  {courses.map((c) => (
                    <optgroup key={c.id} label={c.name}>
                      {c.topics.map((t) => (
                        <option key={t.id} value={t.id} disabled={t.cards < 4}>
                          {t.name} {t.cards < 4 ? "(needs 4 cards)" : `(${t.cards})`}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button type="button" className="btn btn--primary" onClick={start} disabled={!topicId || loading}>
                  {loading ? <span className="spinner" aria-hidden="true" /> : <Icon name="play" size={18} />} Start quiz
                </button>
              </div>
            </div>
          )}
        </section>
      ) : (
        q && (
          <section className="quiz" aria-live="polite">
            <p className="eyebrow">
              {quiz.topic} · Question {i + 1} of {quiz.questions.length}
            </p>
            <div className="quiz__bar" aria-hidden="true">
              <span style={{ width: `${(i / quiz.questions.length) * 100}%` }} />
            </div>
            <h2 className="quiz__q">{q.question}</h2>
            <ul className="quiz__opts">
              {q.options.map((o, n) => {
                const state = picked === null ? "" : n === q.answer ? "is-right" : n === picked ? "is-wrong" : "is-dim";
                return (
                  <li key={n}>
                    <button type="button" className={`opt ${state}`} onClick={() => choose(n)} disabled={picked !== null} aria-pressed={picked === n}>
                      <span className="opt__letter">{"ABCD"[n]}</span>
                      <span>{o}</span>
                      {picked !== null && n === q.answer && <Icon name="check" size={18} title="Correct answer" />}
                    </button>
                  </li>
                );
              })}
            </ul>
            {picked !== null && (
              <button type="button" className="btn btn--primary" onClick={next} autoFocus>
                {i + 1 >= quiz.questions.length ? "See result" : "Next question"} <Icon name="arrow" size={18} />
              </button>
            )}
          </section>
        )
      )}
    </div>
  );
}
