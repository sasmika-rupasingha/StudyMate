import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui";
import { api } from "../api/client";
import { useApp } from "../state";

const LENGTHS = [25, 50];

/** Pomodoro-style focus timer in the top bar. Finished sessions are logged to the server. */
export function FocusTimer() {
  const { courses, toast, run } = useApp();
  const [open, setOpen] = useState(false);
  const [length, setLength] = useState(25);
  const [topicId, setTopicId] = useState("");
  const [endsAt, setEndsAt] = useState<number | null>(null);
  const [left, setLeft] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!endsAt) return;
    const tick = () => {
      const ms = endsAt - Date.now();
      if (ms <= 0) {
        setEndsAt(null);
        setLeft(0);
        run(() => api("POST", "/focus", { minutes: length, topicId: topicId || null }), `Nice. ${length} minutes of focus logged.`);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") new Notification("Focus session done", { body: "Time for a short break." });
        return;
      }
      setLeft(Math.ceil(ms / 1000));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [endsAt, length, topicId, run]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const running = endsAt !== null;
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");

  const stop = () => {
    const done = Math.floor((length * 60 - left) / 60);
    setEndsAt(null);
    if (done >= 5) run(() => api("POST", "/focus", { minutes: done, topicId: topicId || null }), `${done} minutes logged.`);
    else toast("Session stopped. Under 5 minutes isn't logged.");
  };

  return (
    <div className="timer" ref={ref}>
      <button type="button" className={`timer__btn ${running ? "is-running" : ""}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="timer" size={18} />
        <span aria-live="off">{running ? `${mm}:${ss}` : "Focus"}</span>
      </button>
      {open && (
        <div className="timer__menu" role="dialog" aria-label="Focus timer">
          <p className="eyebrow">Focus session</p>
          {running ? (
            <>
              <p className="timer__big" aria-live="polite">
                {mm}:{ss}
              </p>
              <button type="button" className="btn btn--quiet" onClick={stop}>
                <Icon name="pause" size={18} /> Stop and log
              </button>
            </>
          ) : (
            <>
              <div className="segmented__row" role="radiogroup" aria-label="Length">
                {LENGTHS.map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={length === n} className={`segmented__opt ${length === n ? "is-on" : ""}`} onClick={() => setLength(n)}>
                    {n} min
                  </button>
                ))}
              </div>
              <label className="field__label" htmlFor="focus-topic">
                Topic
              </label>
              <select id="focus-topic" className="input input--sm" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                <option value="">General study</option>
                {courses.map((c) => (
                  <optgroup key={c.id} label={c.name}>
                    {c.topics.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                className="btn btn--primary"
                onClick={() => {
                  if (typeof Notification !== "undefined" && Notification.permission === "default") Notification.requestPermission().catch(() => undefined);
                  setEndsAt(Date.now() + length * 60_000);
                }}
              >
                <Icon name="play" size={18} /> Start {length} minutes
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
