import { useState } from "react";
import type { Me } from "../api/types";
import { Avatar, Field, Icon, PageHeader } from "../ui";
import { api } from "../api/client";
import { useApp } from "../state";
import { WEEKDAYS, minutes } from "../lib/format";

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // Monday first

export function Settings() {
  const { me, setMe, run, signOut } = useApp();
  const [avail, setAvail] = useState<Record<string, number>>(me.availability);
  const [goal, setGoal] = useState(me.dailyGoal);
  const total = Object.values(avail).reduce((s, m) => s + m, 0);

  const save = async () => {
    const res = await run(() => api<Me>("PUT", "/me/settings", { availability: avail, dailyGoal: goal }), "Saved. Your plan now uses these hours.");
    if (res) setMe(res);
  };

  return (
    <div className="page">
      <PageHeader eyebrow="Your account" title="Settings" intro="How much time you have, and how many cards a day you aim for." />
      <div className="settings">
        <section className="setrow" aria-labelledby="s-prof">
          <div className="setrow__label">
            <h2 id="s-prof" className="h3">
              Profile
            </h2>
          </div>
          <div className="profilecard">
            <Avatar person={{ name: me.name }} size="xl" />
            <div>
              <p className="profilecard__name">{me.name}</p>
              <p className="muted">{me.email}</p>
            </div>
            <button type="button" className="btn btn--quiet" onClick={signOut}>
              Sign out
            </button>
          </div>
        </section>

        <section className="setrow" aria-labelledby="s-time">
          <div className="setrow__label">
            <h2 id="s-time" className="h3">
              Study time
            </h2>
            <p className="muted">Minutes free each day. The planner never fills more than this.</p>
          </div>
          <div className="stack">
            <div className="avail">
              {ORDER.map((d) => (
                <label key={d} className="avail__day">
                  <span>{WEEKDAYS[d]}</span>
                  <input
                    type="range"
                    min={0}
                    max={300}
                    step={15}
                    value={avail[String(d)] ?? 0}
                    onChange={(e) => setAvail((a) => ({ ...a, [String(d)]: Number(e.target.value) }))}
                    aria-valuetext={minutes(avail[String(d)] ?? 0)}
                  />
                  <output>{avail[String(d)] ? minutes(avail[String(d)]) : "Off"}</output>
                </label>
              ))}
            </div>
            <p className="muted">{minutes(total)} a week.</p>
          </div>
        </section>

        <section className="setrow" aria-labelledby="s-goal">
          <div className="setrow__label">
            <h2 id="s-goal" className="h3">
              Daily goal
            </h2>
          </div>
          <Field label="Cards to review per day">
            {(p) => <input {...p} type="number" min={5} max={500} className="input input--sm" value={goal} onChange={(e) => setGoal(Math.max(5, Math.min(500, Number(e.target.value) || 5)))} />}
          </Field>
        </section>

        <div className="form__actions">
          <button type="button" className="btn btn--primary" onClick={save}>
            <Icon name="check" size={18} /> Save settings
          </button>
        </div>
      </div>
    </div>
  );
}
