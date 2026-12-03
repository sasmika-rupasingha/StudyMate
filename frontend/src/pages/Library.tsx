import { useRef, useState, type CSSProperties, type DragEvent, type FormEvent } from "react";
import type { Card, Course, Topic } from "../api/types";
import { ErrorSummary, Field, FormFooter, Icon, PageHeader, Panel, useFormSubmit, type FormErrors } from "../ui";
import { api, upload } from "../api/client";
import { useApp, useData } from "../state";
import { Empty } from "../components/art";

const SOURCE_LABEL = { manual: "Written by you", gemini: "Made by AI", offline: "Made from your notes" };

function CourseForm({ onClose }: { onClose: () => void }) {
  const { run } = useApp();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const { errors, saving, submit, formRef } = useFormSubmit(
    (): FormErrors => (name.trim() ? {} : { name: "Name the course." }),
    async () => {
      await run(() => api("POST", "/courses", { name: name.trim(), code: code.trim() }), `${name.trim()} added.`);
      onClose();
    },
  );
  return (
    <Panel open onClose={onClose} eyebrow="Library" title="Add a course" footer={<FormFooter formId="course-form" saving={saving} label="Add course" onCancel={onClose} />}>
      <form id="course-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <Field label="Course name" error={errors.name}>
          {(p) => <input {...p} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Operating Systems" />}
        </Field>
        <Field label="Module code" optional>
          {(p) => <input {...p} className="input" value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. IT2060" />}
        </Field>
      </form>
    </Panel>
  );
}

function UploadPanel({ course, onClose }: { course: Course; onClose: () => void }) {
  const { toast } = useApp();
  const { run } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [topicName, setTopicName] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pick = (f: File | undefined) => {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".pdf")) return setErrors({ file: "Choose a PDF file." });
    if (f.size > 10 * 1024 * 1024) return setErrors({ file: "PDFs can be up to 10 MB." });
    setErrors({});
    setFile(f);
    if (!topicName) setTopicName(f.name.replace(/\.pdf$/i, ""));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!file) return setErrors({ file: "Choose a PDF first." });
    setBusy(true);
    const form = new FormData();
    form.append("courseId", course.id);
    form.append("topicName", topicName.trim());
    form.append("file", file);
    const res = await run(
      () => upload<{ cards: number; topic: string; generator: string }>("/documents", form),
    );
    setBusy(false);
    if (res) {
      toast(`${res.cards} cards made for "${res.topic}"${res.generator === "offline" ? " (offline card maker)" : ""}.`);
      onClose();
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    pick(e.dataTransfer.files[0]);
  };

  return (
    <Panel
      open
      onClose={onClose}
      eyebrow={course.name}
      title="Turn a PDF into flashcards"
      footer={<FormFooter formId="upload-form" saving={busy} label="Make flashcards" onCancel={onClose} />}
    >
      <form id="upload-form" onSubmit={submit} noValidate className="form">
        <div
          className={`dropzone ${file ? "has-file" : ""} ${errors.file ? "has-error" : ""}`}
          onDragOver={(e) => e.preventDefault()}
          onDrop={onDrop}
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
          role="button"
          tabIndex={0}
          aria-describedby="drop-help"
        >
          <Icon name="upload" size={28} />
          <strong>{file ? file.name : "Drop a lecture PDF here, or choose one"}</strong>
          <span id="drop-help" className="muted">
            {file ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : "Up to 10 MB. Text PDFs work best; scanned pages aren't supported yet."}
          </span>
          <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => pick(e.target.files?.[0])} />
        </div>
        {errors.file && (
          <p className="field__error" role="alert">
            {errors.file}
          </p>
        )}
        <Field label="Topic name" hint="The new cards go into this topic.">
          {(p) => <input {...p} className="input" value={topicName} onChange={(e) => setTopicName(e.target.value)} />}
        </Field>
        <p className="microcopy">
          <Icon name="info" size={16} /> With a Gemini key the cards are written by AI; without one, StudyMate finds definitions and key terms in your notes. Check them before you
          rely on them.
        </p>
      </form>
    </Panel>
  );
}

function CardForm({ topic, card, onClose }: { topic: Topic; card?: Card; onClose: () => void }) {
  const { run } = useApp();
  const [front, setFront] = useState(card?.front ?? "");
  const [back, setBack] = useState(card?.back ?? "");
  const { errors, saving, submit, formRef } = useFormSubmit(
    () => {
      const e: FormErrors = {};
      if (!front.trim()) e.front = "Write the question.";
      if (!back.trim()) e.back = "Write the answer.";
      return e;
    },
    async () => {
      await run(
        () => (card ? api("PUT", `/cards/${card.id}`, { front, back }) : api("POST", "/cards", { topicId: topic.id, front, back })),
        card ? "Card updated." : "Card added.",
      );
      onClose();
    },
  );
  return (
    <Panel open onClose={onClose} eyebrow={topic.name} title={card ? "Edit card" : "Write a card"} footer={<FormFooter formId="card-form" saving={saving} label="Save card" onCancel={onClose} />}>
      <form id="card-form" ref={formRef} onSubmit={submit} noValidate className="form">
        <ErrorSummary errors={errors} />
        <Field label="Front (question)" error={errors.front}>
          {(p) => <textarea {...p} className="input" rows={3} value={front} onChange={(e) => setFront(e.target.value)} />}
        </Field>
        <Field label="Back (answer)" error={errors.back}>
          {(p) => <textarea {...p} className="input" rows={4} value={back} onChange={(e) => setBack(e.target.value)} />}
        </Field>
      </form>
    </Panel>
  );
}

function TopicCards({ topic }: { topic: Topic }) {
  const { run, askConfirm } = useApp();
  const { data, loading } = useData<Card[]>(`/cards?topicId=${encodeURIComponent(topic.id)}`);
  const [editing, setEditing] = useState<Card | "new" | null>(null);
  return (
    <div className="cardlist">
      <div className="toolbar">
        <button type="button" className="btn btn--quiet btn--sm" onClick={() => setEditing("new")}>
          <Icon name="plus" size={16} /> Write a card
        </button>
        <a href="#quiz" className="btn btn--text btn--sm">
          <Icon name="target" size={16} /> Quiz this topic
        </a>
      </div>
      {loading && !data ? (
        <p className="muted">Loading cards…</p>
      ) : !data?.length ? (
        <p className="muted">No cards yet.</p>
      ) : (
        <ul className="cardlist__items">
          {data.map((c) => (
            <li key={c.id} className="minicard">
              <p className="minicard__front">{c.front}</p>
              <p className="minicard__back">{c.back}</p>
              <p className="minicard__meta">
                {SOURCE_LABEL[c.source]} · {c.reps ? `seen ${c.reps}×` : "new"}
              </p>
              <div className="minicard__actions">
                <button type="button" className="icon-btn icon-btn--sm" aria-label="Edit card" onClick={() => setEditing(c)}>
                  <Icon name="edit" size={16} />
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--sm icon-btn--danger"
                  aria-label="Delete card"
                  onClick={() =>
                    askConfirm({ title: "Delete this card?", body: c.front, confirmLabel: "Delete card", danger: true, onConfirm: () => run(() => api("DELETE", `/cards/${c.id}`), "Card deleted.") })
                  }
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {editing && <CardForm topic={topic} card={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

export function Library() {
  const { courses, run, askConfirm } = useApp();
  const [adding, setAdding] = useState(false);
  const [uploadFor, setUploadFor] = useState<Course | null>(null);
  const [openTopic, setOpenTopic] = useState<string | null>(null);
  const [newTopic, setNewTopic] = useState<Record<string, string>>({});

  return (
    <div className="page">
      <PageHeader
        eyebrow="Your courses"
        title="Library"
        intro="Courses, topics and the cards inside them. Upload lecture notes to make cards, or write your own."
        cta={
          <button type="button" className="btn btn--primary phead__cta" onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} /> Add course
          </button>
        }
      />
      {courses.length === 0 ? (
        <Empty
          title="No courses yet"
          action={
            <button type="button" className="btn btn--primary" onClick={() => setAdding(true)}>
              <Icon name="plus" size={18} /> Add your first course
            </button>
          }
        >
          Start with a course, then upload a lecture PDF.
        </Empty>
      ) : (
        <div className="courses">
          {courses.map((c) => (
            <section key={c.id} className="course" style={{ "--course": c.color } as CSSProperties} aria-labelledby={`c-${c.id}`}>
              <header className="course__head">
                <div>
                  {c.code && <p className="eyebrow">{c.code}</p>}
                  <h2 id={`c-${c.id}`} className="h3">
                    {c.name}
                  </h2>
                </div>
                <div className="course__actions">
                  <button type="button" className="btn btn--primary btn--sm" onClick={() => setUploadFor(c)}>
                    <Icon name="upload" size={16} /> Upload PDF
                  </button>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    aria-label={`Delete ${c.name}`}
                    onClick={() =>
                      askConfirm({
                        title: `Delete ${c.name}?`,
                        body: "Its topics, cards, quiz results and exams are deleted too. This can't be undone.",
                        confirmLabel: "Delete course",
                        danger: true,
                        onConfirm: () => run(() => api("DELETE", `/courses/${c.id}`), `${c.name} deleted.`),
                      })
                    }
                  >
                    <Icon name="trash" />
                  </button>
                </div>
              </header>
              <ul className="topics">
                {c.topics.map((t) => (
                  <li key={t.id} className={`topic ${openTopic === t.id ? "is-open" : ""}`}>
                    <button type="button" className="topic__row" aria-expanded={openTopic === t.id} onClick={() => setOpenTopic(openTopic === t.id ? null : t.id)}>
                      <Icon name="cards" size={18} />
                      <span className="topic__name">{t.name}</span>
                      <span className="count">{t.cards}</span>
                      <Icon name="down" size={16} className="topic__chev" />
                    </button>
                    {openTopic === t.id && <TopicCards topic={t} />}
                  </li>
                ))}
              </ul>
              <form
                className="topic-add"
                onSubmit={(e) => {
                  e.preventDefault();
                  const name = (newTopic[c.id] ?? "").trim();
                  if (!name) return;
                  run(() => api("POST", "/topics", { courseId: c.id, name }), `Topic "${name}" added.`).then(() => setNewTopic((s) => ({ ...s, [c.id]: "" })));
                }}
              >
                <label className="sr-only" htmlFor={`nt-${c.id}`}>
                  New topic in {c.name}
                </label>
                <input id={`nt-${c.id}`} className="input input--sm" placeholder="Add a topic" value={newTopic[c.id] ?? ""} onChange={(e) => setNewTopic((s) => ({ ...s, [c.id]: e.target.value }))} />
                <button type="submit" className="btn btn--quiet btn--sm">
                  <Icon name="plus" size={16} /> Add
                </button>
              </form>
            </section>
          ))}
        </div>
      )}
      {adding && <CourseForm onClose={() => setAdding(false)} />}
      {uploadFor && <UploadPanel course={uploadFor} onClose={() => setUploadFor(null)} />}
    </div>
  );
}
