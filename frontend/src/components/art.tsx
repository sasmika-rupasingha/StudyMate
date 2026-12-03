import type { ReactNode, SVGProps } from "react";
import { EmptyState } from "../ui";

/** StudyMate's mark: an open notebook with a spark. */
export function Mark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M8 13c5-2 10-2 16 2 6-4 11-4 16-2v24c-5-2-10-2-16 2-6-4-11-4-16-2z" />
      <path d="M24 15v24" />
      <path d="M36 4l1.4 3.6L41 9l-3.6 1.4L36 14l-1.4-3.6L31 9l3.6-1.4z" fill="var(--warm)" stroke="none" />
    </svg>
  );
}

/** Stack of index cards, used on empty states and the sign-in page. */
export function CardStack({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 220 160" aria-hidden="true">
      <rect x="40" y="30" width="140" height="96" rx="10" fill="var(--accent-wash)" transform="rotate(-8 110 78)" />
      <rect x="40" y="30" width="140" height="96" rx="10" fill="var(--warm-wash)" transform="rotate(5 110 78)" />
      <rect x="40" y="30" width="140" height="96" rx="10" fill="var(--white)" stroke="var(--line-strong)" />
      <path d="M58 56h70M58 72h104M58 88h84" stroke="var(--line-strong)" strokeWidth="5" strokeLinecap="round" />
      <circle cx="160" cy="54" r="9" fill="var(--accent)" />
    </svg>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <EmptyState title={title} action={action} art={<CardStack className="empty__art" />}>
      {children}
    </EmptyState>
  );
}

/** Circular progress (0..1). */
export function Ring({ value, size = 120, label }: { value: number; size?: number; label: ReactNode }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--accent-wash)" strokeWidth="10" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="var(--accent)" strokeWidth="10" strokeLinecap="round" strokeDasharray={`${c * v} ${c}`} transform="rotate(-90 60 60)" />
      </svg>
      <div className="ring__label">{label}</div>
    </div>
  );
}
