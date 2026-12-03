import type { CSSProperties } from "react";
import type { TodayView } from "../api/types";
import { Icon, Skeleton } from "../ui";
import { useApp, useData } from "../state";
import { dayLabel, formatDate, minutes } from "../lib/format";
import { Empty, Ring } from "../components/art";

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

export function Today() {
  const { me, courses } = useApp();
  const { data, error, loading } = useData<TodayView>("/today");

  if (loading && !data) return <Skeleton label="Loading today" />;
  if (error || !data) return <Empty title="Couldn't load today">{error}</Empty>;

  const goal = Math.min(data.dailyGoal, data.due + data.reviewedToday) || data.dailyGoal;
  const maxWeek = Math.max(30, ...data.week.map((w) => w.minutes));
  const color = (id: string) => courses.find((c) => c.id === id)?.color ?? "var(--accent)";

  return (
    <div className="page">
      <section className="hello">
        <div>
          <p className="eyebrow">Your study day</p>
          <h1 className="display">
            {greeting()}, <em>{me.first}.</em>
          </h1>
          <p className="lead">
            {data.due ? `${data.due} card${data.due === 1 ? "" : "s"} ready for review` : "No cards due. A good day to add new notes"}
            {data.plan.length ? `, and ${minutes(data.plan.reduce((s, b) => s + b.minutes, 0))} planned.` : "."}
          </p>
          <div className="hello__actions">
            <a href="#review" className="btn btn--primary">
              <Icon name="cards" size={18} /> Start review
            </a>
            <a href="#library" className="btn btn--quiet">
              <Icon name="upload" size={18} /> Add a lecture PDF
            </a>
          </div>
        </div>
        <Ring
          value={goal ? data.reviewedToday / goal : 0}
          size={150}
          label={
            <>
              <strong>{data.reviewedToday}</strong>
              <span>of {goal} cards</span>
            </>
          }
        />
      </section>

      <div className="split">
        <section className="split__main band" aria-labelledby="plan-h">
          <header className="sec-head">
            <h2 id="plan-h" className="h2">
              Today's plan
            </h2>
            <a href="#planner" className="link-arrow">
              Full plan <Icon name="arrow" size={16} />
            </a>
          </header>
          {data.plan.length === 0 ? (
            <Empty title="Nothing planned today" action={<a href="#planner" className="btn btn--quiet">Add an exam date</a>}>
              Add your exam dates and StudyMate plans each day for you.
            </Empty>
          ) : (
            <ol className="blocks">
              {data.plan.map((b, i) => (
                <li key={i} className={`block block--${b.kind}`} style={{ "--course": b.color } as CSSProperties}>
                  <span className="block__min">{b.minutes} min</span>
                  <span className="block__what">
                    <strong>{b.topic}</strong>
                    <small>
                      {b.course} · {b.kind === "learn" ? "Learn and practise" : "Review"}
                    </small>
                  </span>
                  <a className="btn btn--text btn--sm" href={b.topicId ? `#review` : "#quiz"}>
                    {b.kind === "learn" ? "Study" : "Review"} <Icon name="arrow" size={14} />
                  </a>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="split__side" aria-labelledby="exams-h">
          <header className="sec-head">
            <h2 id="exams-h" className="h2">
              Countdown
            </h2>
          </header>
          {data.exams.length === 0 ? (
            <p className="muted">No exams added yet.</p>
          ) : (
            <ul className="countdown">
              {data.exams.map((e) => (
                <li key={e.id} style={{ "--course": color(e.courseId) } as CSSProperties}>
                  <span className="countdown__n">{e.daysLeft}</span>
                  <span className="countdown__unit">{e.daysLeft === 1 ? "day" : "days"}</span>
                  <span className="countdown__what">
                    <strong>{e.title}</strong>
                    <small>{dayLabel(e.date)}</small>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <h2 className="h3 week__h">Focus this week</h2>
          <div className="week" role="img" aria-label={`Focus minutes for the last seven days: ${data.week.map((w) => `${formatDate(w.date, { weekday: "short" })} ${w.minutes}`).join(", ")}`}>
            {data.week.map((w) => (
              <div key={w.date} className="week__day">
                <span className="week__bar" style={{ height: `${Math.max(4, (w.minutes / maxWeek) * 100)}%` }} />
                <span className="week__lbl">{formatDate(w.date, { weekday: "narrow" })}</span>
              </div>
            ))}
          </div>
          <p className="muted">{minutes(data.focusMinutes)} focused today.</p>
        </section>
      </div>
    </div>
  );
}
