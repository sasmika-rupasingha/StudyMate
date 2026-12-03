import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError } from "./api/client";
import type { Course, Exam, Me } from "./api/types";
import { uid } from "./lib/uid";
import type { ConfirmRequest, Toast } from "./ui";

interface App {
  me: Me;
  setMe: (m: Me) => void;
  courses: Course[];
  exams: Exam[];
  /** Re-fetch courses and exams after a change. */
  refresh: () => Promise<void>;
  /** Bumped after changes so pages re-fetch their own data. */
  version: number;
  toast: (message: string, opts?: Omit<Toast, "id" | "message">) => void;
  toasts: Toast[];
  dismissToast: (id: string) => void;
  confirm: ConfirmRequest | null;
  askConfirm: (c: ConfirmRequest | null) => void;
  /** Run an API change, show its error as a toast, refresh after. */
  run: <T>(fn: () => Promise<T>, success?: string) => Promise<T | undefined>;
  signOut: () => void;
}

const Ctx = createContext<App | null>(null);

export function AppProvider({ me: initialMe, onSignOut, children }: { me: Me; onSignOut: () => void; children: ReactNode }) {
  const [me, setMe] = useState(initialMe);
  const [courses, setCourses] = useState<Course[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [version, setVersion] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [confirm, askConfirm] = useState<ConfirmRequest | null>(null);

  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const toast = useCallback(
    (message: string, opts: Omit<Toast, "id" | "message"> = {}) => {
      const id = uid();
      setToasts((t) => [...t.slice(-2), { id, message, ...opts }]);
      setTimeout(() => dismissToast(id), opts.duration || 5200);
    },
    [dismissToast],
  );

  const refresh = useCallback(async () => {
    const [c, e] = await Promise.all([api<Course[]>("GET", "/courses"), api<Exam[]>("GET", "/exams")]);
    setCourses(c);
    setExams(e);
    setVersion((v) => v + 1);
  }, []);

  useEffect(() => {
    refresh().catch(() => toast("Couldn't load your courses. Is the StudyMate server running?", { tone: "warn" }));
  }, [refresh, toast]);

  const run = useCallback(
    async <T,>(fn: () => Promise<T>, success?: string) => {
      try {
        const out = await fn();
        if (success) toast(success);
        await refresh();
        return out;
      } catch (err) {
        toast((err as ApiError).message, { tone: "warn" });
        return undefined;
      }
    },
    [refresh, toast],
  );

  const value: App = { me, setMe, courses, exams, refresh, version, toast, toasts, dismissToast, confirm, askConfirm, run, signOut: onSignOut };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside <AppProvider>");
  return v;
}

/** Fetch `path` and re-fetch whenever the app's data version changes. */
export function useData<T>(path: string | null) {
  const { version } = useApp();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!path) return;
    let alive = true;
    setLoading(true);
    api<T>("GET", path)
      .then((d) => alive && (setData(d), setError(null)))
      .catch((e: ApiError) => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [path, version, tick]);

  return { data, error, loading, reload: () => setTick((t) => t + 1) };
}
