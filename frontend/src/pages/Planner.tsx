import { useState, type CSSProperties } from "react";
import type { PlanBlock } from "../api/types";
import { ErrorSummary, Field, FormFooter, Icon, PageHeader, Panel, Skeleton, useFormSubmit, type FormErrors } from "../ui";
import { api } from "../api/client";
import { useApp, useData } from "../state";
import { dayLabel, formatDate, groupBy, minutes, toISODate } from "../lib/format";
import { Empty } from "../components/art";

function ExamForm({ onClose }: { onClose: () => void }) {
  const { courses, run } = useApp();
  const [courseId, setCourseId] = useState(courses[0]?.id ?? "");
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const today = toISODate(new Date());
  const { errors, saving, submit, formRef } = useFormSubmit(
    () => {
      const e: FormErrors = {};
      if (!courseId) e.courseId = "Choose a course.";
      if (!title.trim()) e.title = "Name the exam.";
      if (!date) e.date = "Choose the exam date.";
      else if (date < today) e.date = "That date has already passed.";
      return e;
    },
    async () => {
      await run(() => api("POST", "/exams", { courseId, title: title.trim(), date }), "Exam added. Your plan has been updated.");
      onClose();
    },
  );
  return (
    <Panel open onClose={onClose} eyebrow="Exam planner" title="Add an exam" footer={<FormFooter formId="exam-form" saving={saving} label="Add exam" onCancel={onClose} />}>
      <form id="exam-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <Field label="Course" error={errors.courseId}>
          {(p) => (
            <select {...p} className="input" value={courseId} onChange={(e) => setCourseId(e.target.value)}>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Exam" error={errors.title}>
          {(p) => <input {...p} className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mid-term exam" />}
        </Field>
        <Field label="Date" error={errors.date}>
          {(p) => <input {...p} type="date" min={today} className="input" value={date} onChange={(e) => setDate(e.target.value)} />}
        </Field>
        <p className="microcopy">
          <Icon name="info" size={16} /> Study time per weekday is set in Settings.
        </p>
      </form>
    </Panel>
  );
}

export function Planner() {
  const { courses, exams, run, askConfirm } = useApp();
  const [adding, setAdding] = useState(false);
  const { data, loading } = useData<{ blocks: PlanBlock[] }>("/plan?days=21");
  const course = (id: string) => courses.find((c) => c.id === id);
  const days = groupBy(data?.blocks ?? [], (b) => b.date);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Exam countdown"
        title="Your study plan"
        intro="Closer exams and weaker topics get more time. The day before an exam is a mixed review of that course only."
        cta={
          <button type="button" className="btn btn--primary phead__cta" onClick={() => setAdding(true)} disabled={!courses.length}>
            <Icon name="plus" size={18} /> Add exam
          </button>
        }
      />

      <ul className="exams">
        {exams.map((e) => (
          <li key={e.id} className="exam" style={{ "--course": course(e.courseId)?.color ?? "var(--accent)" } as CSSProperties}>
            <span className="exam__date">
              <strong>{formatDate(e.date, { day: "numeric" })}</strong>
              {formatDate(e.date, { month: "short" })}
            </span>
            <span className="exam__what">
              <strong>{e.title}</strong>
              <small>{course(e.courseId)?.name}</small>
            </span>
            <button
              type="button"
              className="icon-btn icon-btn--sm icon-btn--danger"
              aria-label={`Remove ${e.title}`}
              onClick={() => askConfirm({ title: `Remove ${e.title}?`, body: "Its study blocks are removed from the plan.", confirmLabel: "Remove exam", danger: true, onConfirm: () => run(() => api("DELETE", `/exams/${e.id}`), "Exam removed.") })}
            >
              <Icon name="x" size={16} />
            </button>
          </li>
        ))}
      </ul>

      {loading && !data ? (
        <Skeleton label="Building your plan" />
      ) : days.length === 0 ? (
        <Empty
          title="No plan yet"
          action={
            courses.length ? (
              <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>
                <Icon name="plus" size={18} /> Add an exam
              </button>
            ) : (
              <a href="#library" className="btn btn--primary">
                Add a course first
              </a>
            )
          }
        >
          Add an exam date and StudyMate fills the days before it.
        </Empty>
      ) : (
        <div className="plan">
          {days.map(([date, blocks]) => (
            <section key={date} className="plan__day" aria-label={formatDate(date, { weekday: "long", day: "numeric", month: "long" })}>
              <h2 className="plan__date">
                <span>{dayLabel(date)}</span>
                <small>{minutes(blocks.reduce((s, b) => s + b.minutes, 0))}</small>
              </h2>
              <ol className="blocks">
                {blocks.map((b, i) => (
                  <li key={i} className={`block block--${b.kind}`} style={{ "--course": b.color } as CSSProperties}>
                    <span className="block__min">{b.minutes} min</span>
                    <span className="block__what">
                      <strong>{b.topic}</strong>
                      <small>
                        {b.course} · {b.kind === "learn" ? "Learn and practise" : "Review"}
                      </small>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}
      {adding && <ExamForm onClose={() => setAdding(false)} />}
    </div>
  );
}
