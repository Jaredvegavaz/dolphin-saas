export function AccessTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-3xl leading-tight font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
        {title}
      </h1>
      <p className="text-base text-[var(--ink-muted)]">{subtitle}</p>
    </div>
  );
}
