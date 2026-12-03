import type { CSSProperties } from "react";
import type { TopicStat } from "../api/types";
import { Icon, PageHeader, Skeleton } from "../ui";
import { useData } from "../state";
import { percent } from "../lib/format";
import { Empty } from "../components/art";

// Weakness is 0 (known well) to 1 (not known). 0.35 is roughly a quiz score under 50% or a card forgotten often;
// below 0.2 is roughly 75%+ with cards remembered.
const PRACTISE_FROM = 0.35;
const STRONG_BELOW = 0.2;

/** Radar of up to 8 topics: the further out, the stronger. */
function Radar({ topics }: { topics: TopicStat[] }) {
  const items = topics.slice(0, 8);
  const n = items.length;
  const R = 110;
  const at = (i: number, r: number) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2;
    return [150 + Math.cos(a) * r, 150 + Math.sin(a) * r];
  };
  const poly = items.map((t, i) => at(i, R * (1 - t.weakness)).join(",")).join(" ");
  return (
    <svg viewBox="0 0 300 300" className="radar" role="img" aria-label="Topic strength radar">
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={items.map((_, i) => at(i, R * k).join(",")).join(" ")} fill="none" stroke="var(--line-strong)" strokeDasharray={k === 1 ? undefined : "2 4"} />
      ))}
      {items.map((_, i) => {
        const [x, y] = at(i, R);
        return <line key={i} x1="150" y1="150" x2={x} y2={y} stroke="var(--line)" />;
      })}
      <polygon points={poly} fill="var(--accent)" fillOpacity=".18" stroke="var(--accent)" strokeWidth="2" />
      {items.map((t, i) => {
        const [x, y] = at(i, R * (1 - t.weakness));
        const [lx, ly] = at(i, R + 22);
        return (
          <g key={t.topicId}>
            <circle cx={x} cy={y} r="4" fill={t.color} />
            <text x={lx} y={ly} textAnchor={lx < 140 ? "end" : lx > 160 ? "start" : "middle"} dominantBaseline="middle" className="radar__lbl">
              {t.topic.length > 16 ? `${t.topic.slice(0, 15)}…` : t.topic}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function Insights() {
  const { data, loading } = useData<{ topics: TopicStat[] }>("/insights");
  const topics = data?.topics ?? [];
  return (
    <div className="page">
      <PageHeader eyebrow="Weak-topic radar" title="Where to spend your time" intro="Built from your quiz scores (recent ones count more) and how often you forget cards. Weaker topics get more time in your plan." />
      {loading && !data ? (
        <Skeleton label="Working out your topics" />
      ) : topics.length < 3 ? (
        <Empty title="Not enough topics yet" action={<a href="#quiz" className="btn btn--primary">Take a quiz</a>}>
          Add at least three topics and take a few quizzes to see your radar.
        </Empty>
      ) : (
        <div className="insights">
          <section className="band">
            <Radar topics={topics} />
          </section>
          <section>
            <h2 className="h3">Weakest first</h2>
            <ol className="weak">
              {topics.map((t) => (
                <li key={t.topicId} className="weak__item" style={{ "--course": t.color } as CSSProperties}>
                  <span className="weak__bar" aria-hidden="true">
                    <span style={{ width: `${Math.round(t.weakness * 100)}%` }} />
                  </span>
                  <span className="weak__what">
                    <strong>{t.topic}</strong>
                    <small>
                      {t.course} · quiz {percent(t.accuracy)} · {t.cards} cards · forgotten {t.lapses}×
                    </small>
                  </span>
                  {!t.known ? (
                    <span className="pill-tag pill-tag--soft">Not tested yet</span>
                  ) : t.weakness >= PRACTISE_FROM ? (
                    <a href="#quiz" className="btn btn--text btn--sm">
                      <Icon name="target" size={16} /> Practise
                    </a>
                  ) : t.weakness >= STRONG_BELOW ? (
                    <span className="pill-tag pill-tag--soft">Getting there</span>
                  ) : (
                    <span className="pill-tag">Strong</span>
                  )}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
}
