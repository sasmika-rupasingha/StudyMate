import { useEffect, useState } from "react";
import type { Card, Grade } from "../api/types";
import { Icon, PageHeader, Skeleton } from "../ui";
import { api } from "../api/client";
import { useApp, useData } from "../state";
import { interval } from "../lib/format";
import { Empty, Ring } from "../components/art";

const BUTTONS: { grade: Grade; label: string; key: string }[] = [
  { grade: "again", label: "Again", key: "1" },
  { grade: "hard", label: "Hard", key: "2" },
  { grade: "good", label: "Good", key: "3" },
  { grade: "easy", label: "Easy", key: "4" },
];

export function Review() {
  const { courses, toast } = useApp();
  const [topicId, setTopicId] = useState("");
  const { data, loading, reload } = useData<{ total: number; cards: Card[] }>(`/review/due${topicId ? `?topicId=${encodeURIComponent(topicId)}` : ""}`);
  const [queue, setQueue] = useState<Card[]>([]);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data) {
      setQueue(data.cards);
      setShown(false);
    }
  }, [data]);

  const card = queue[0];
  const topicName = (id: string) => courses.flatMap((c) => c.topics.map((t) => ({ ...t, course: c.name }))).find((t) => t.id === id);

  const answer = async (grade: Grade) => {
    if (!card || busy) return;
    setBusy(true);
    try {
      await api("POST", `/cards/${card.id}/review`, { grade });
      setDone((d) => d + 1);
      // "Again" puts the card back at the end of today's queue.
      setQueue((q) => (grade === "again" ? [...q.slice(1), card] : q.slice(1)));
      setShown(false);
    } catch (e) {
      toast((e as Error).message, { tone: "warn" });
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, select, textarea")) return;
      if (e.key === " " && card && !shown) {
        e.preventDefault();
        setShown(true);
      }
      const b = BUTTONS.find((x) => x.key === e.key);
      if (b && shown) answer(b.grade);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const total = (data?.total ?? 0) + done;
  const t = card ? topicName(card.topicId) : undefined;

  return (
    <div className="page">
      <PageHeader eyebrow="Spaced repetition" title="Review cards" intro="Say the answer in your head, then check. Be honest: StudyMate uses your answer to decide when the card comes back." />
      <div className="toolbar">
        <label className="selectwrap">
          <span className="sr-only">Topic</span>
          <select className="input input--sm" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">All due cards</option>
            {courses.map((c) => (
              <optgroup key={c.id} label={c.name}>
                {c.topics.map((tp) => (
                  <option key={tp.id} value={tp.id}>
                    {tp.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <Ring value={total ? done / total : 0} size={56} label={<span className="ring__small">{done}</span>} />
      </div>

      {loading && !data ? (
        <Skeleton label="Loading cards" />
      ) : !card ? (
        <Empty
          title={done ? "All done for now" : "Nothing due"}
          action={
            <button type="button" className="btn btn--quiet" onClick={reload}>
              Check again
            </button>
          }
        >
          {done ? `You reviewed ${done} card${done === 1 ? "" : "s"}. They'll come back when you're about to forget them.` : "Come back later, or add new notes in the Library."}
        </Empty>
      ) : (
        <section className="flash" aria-live="polite">
          <p className="eyebrow">
            {t ? `${t.course} · ${t.name}` : "Card"} · {queue.length} left
          </p>
          <div className={`flash__card ${shown ? "is-flipped" : ""}`}>
            <p className="flash__front">{card.front}</p>
            {shown && <p className="flash__back">{card.back}</p>}
          </div>
          {!shown ? (
            <button type="button" className="btn btn--primary flash__show" onClick={() => setShown(true)}>
              Show answer <kbd>Space</kbd>
            </button>
          ) : (
            <div className="grades" role="group" aria-label="How well did you know it?">
              {BUTTONS.map((b) => (
                <button key={b.grade} type="button" className={`grade grade--${b.grade}`} disabled={busy} onClick={() => answer(b.grade)}>
                  <strong>{b.label}</strong>
                  <small>{card.next ? interval(card.next[b.grade]) : ""}</small>
                  <kbd>{b.key}</kbd>
                </button>
              ))}
            </div>
          )}
          <p className="microcopy">
            <Icon name="info" size={16} /> Keys: Space shows the answer, 1–4 choose.
          </p>
        </section>
      )}
    </div>
  );
}
