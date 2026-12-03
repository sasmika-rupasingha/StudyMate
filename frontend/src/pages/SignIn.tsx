import { useState, type FormEvent } from "react";
import { EMAIL_RE, ErrorSummary, Field, Icon, type FormErrors } from "../ui";
import { ApiError, api } from "../api/client";
import type { Me } from "../api/types";
import { CardStack, Mark } from "../components/art";

const DEMO = { email: "demo@studymate.demo", password: "studymate-demo-2026" };

export function SignIn({ onSignedIn, offline }: { onSignedIn: (me: Me) => void; offline?: boolean }) {
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [f, setF] = useState({ name: "", email: "", password: "" });
  const [errors, setErrors] = useState<FormErrors>({});
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((p) => ({ ...p, [k]: v }));

  const send = async (body: { name?: string; email: string; password: string }, path: string) => {
    setBusy(true);
    try {
      onSignedIn(await api<Me>("POST", path, body));
    } catch (err) {
      setErrors({ form: (err as ApiError).message });
    } finally {
      setBusy(false);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const found: FormErrors = {};
    if (mode === "register" && !f.name.trim()) found.name = "Add your name.";
    if (!EMAIL_RE.test(f.email.trim())) found.email = "Enter a valid email address.";
    if (mode === "register" && f.password.length < 10) found.password = "Use at least 10 characters.";
    if (mode === "signin" && !f.password) found.password = "Enter your password.";
    setErrors(found);
    if (Object.keys(found).length) return;
    send(mode === "signin" ? { email: f.email.trim(), password: f.password } : { name: f.name.trim(), email: f.email.trim(), password: f.password }, mode === "signin" ? "/auth/login" : "/auth/register");
  };

  return (
    <main className="auth" id="main-content">
      <section className="auth__intro">
        <span className="brand auth__brand">
          <Mark className="brand__mark" />
          <span className="brand__name">StudyMate</span>
        </span>
        <h1 className="display">
          Learn from <em>your own</em> notes.
        </h1>
        <p className="lead">Upload a lecture PDF and get flashcards and a quiz. StudyMate brings each card back at the right time and plans your days up to every exam.</p>
        <ul className="auth__points">
          <li>
            <Icon name="upload" size={18} /> PDF to flashcards in seconds
          </li>
          <li>
            <Icon name="cards" size={18} /> Spaced repetition, so you remember more with less time
          </li>
          <li>
            <Icon name="calendar" size={18} /> A day-by-day plan that counts down to your exams
          </li>
          <li>
            <Icon name="target" size={18} /> Weak topics found from your quiz results
          </li>
        </ul>
        <CardStack className="auth__art" />
      </section>

      <section className="auth__card" aria-labelledby="auth-h">
        <p className="eyebrow">{mode === "signin" ? "Welcome back" : "Start studying smarter"}</p>
        <h2 id="auth-h" className="h2">
          {mode === "signin" ? "Sign in" : "Create your account"}
        </h2>
        {offline && (
          <p className="callout">
            <Icon name="info" size={18} />
            The StudyMate server isn't running. Start it with <code>docker compose up</code>, then reload.
          </p>
        )}
        <form className="form" onSubmit={submit} noValidate>
          {errors.form ? (
            <div className="callout callout--error" role="alert">
              <Icon name="info" size={18} />
              <p>{errors.form}</p>
            </div>
          ) : (
            <ErrorSummary errors={errors} />
          )}
          {mode === "register" && (
            <Field label="Your name" error={errors.name}>
              {(p) => <input {...p} className="input" value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />}
            </Field>
          )}
          <Field label="Email" error={errors.email}>
            {(p) => <input {...p} type="email" className="input" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" />}
          </Field>
          <Field label="Password" error={errors.password} hint={mode === "register" ? "At least 10 characters." : undefined}>
            {(p) => (
              <input {...p} type="password" className="input" value={f.password} onChange={(e) => set("password", e.target.value)} autoComplete={mode === "signin" ? "current-password" : "new-password"} />
            )}
          </Field>
          <button type="submit" className="btn btn--primary auth__submit" disabled={busy || offline}>
            {busy ? <span className="spinner" aria-hidden="true" /> : <Icon name="arrow" size={18} />}
            {mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>
        <div className="auth__alt">
          <button type="button" className="btn btn--text" onClick={() => setMode(mode === "signin" ? "register" : "signin")}>
            {mode === "signin" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
        </div>
        <hr className="rule" />
        <button type="button" className="btn btn--quiet auth__demo" disabled={busy || offline} onClick={() => send(DEMO, "/auth/login")}>
          <Icon name="spark" size={18} /> Try the demo student account
        </button>
      </section>
    </main>
  );
}
