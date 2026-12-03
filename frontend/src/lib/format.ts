export const parseDate = (s: string) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
};

export const toISODate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const formatDate = (s: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", day: "numeric", month: "short" }) =>
  parseDate(s).toLocaleDateString("en-GB", opts);

/** "Today", "Tomorrow", "Wed 3 Dec". */
export function dayLabel(s: string, today = toISODate(new Date())) {
  const diff = Math.round((parseDate(s).getTime() - parseDate(today).getTime()) / 864e5);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  return formatDate(s);
}

/** 75 -> "1 h 15 min" */
export function minutes(n: number) {
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Days until the next review, as shown under the answer buttons. */
export function interval(days: number) {
  if (days <= 1) return "tomorrow";
  if (days < 30) return `${days} days`;
  if (days < 365) return `${Math.round(days / 30)} mo`;
  return `${(days / 365).toFixed(1)} y`;
}

/** Group items by a key, keeping first-seen order. */
export function groupBy<T>(items: T[], key: (t: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  items.forEach((it) => {
    const k = key(it);
    map.set(k, [...(map.get(k) ?? []), it]);
  });
  return [...map.entries()];
}

export const percent = (x: number | null) => (x === null ? "–" : `${Math.round(x * 100)}%`);

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
