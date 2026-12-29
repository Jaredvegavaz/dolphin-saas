/** Why something could not be saved, next to the button that tried. */
export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="rounded-[var(--radius-control)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] px-3 py-2 text-sm font-medium text-[var(--ink-primary)]"
    >
      {message}
    </p>
  );
}
