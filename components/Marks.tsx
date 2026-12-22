// Pen marks, drawn by hand as paths.
export function Mark({ status, label }: { status: string; label: string }) {
  return (
    <span className={`mark mark-${status}`}>
      {status === "right" && <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 17.5c2.6 2.4 4.6 5 6.3 8.3C14.6 17.6 20 10 28 4.6" /></svg>}
      {status === "wrong" && <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M6.5 6c6 5.6 12.4 12.6 18.6 20.4" /><path d="M25.6 5.4C19 11.4 12.4 18.6 6.6 26.8" /></svg>}
      {status === "unsure" && <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 10.4c.4-4.2 3.2-6.4 6.6-6.2 3.6.2 6 2.6 5.6 6-.5 4.4-6 4.8-6.2 10.6" /><path d="M15.9 26.6v.8" /></svg>}
      <span className="mark-text">{label}</span>
    </span>
  );
}

export function Underline() {
  return (
    <svg className="underline" viewBox="0 0 300 10" preserveAspectRatio="none" aria-hidden="true">
      <path d="M2 5.6c9-4.6 17-4 25 .2s17 4 26-.4 17-3.6 25 .6 17 3.6 26-.8 17-3.2 25 1 17 3.2 26-1 17-3 25 1.2 17 3 26-1.2 17-3.2 25 .8 17 3.4 26-.6 17-3.2 25 .6" />
    </svg>
  );
}
