export function CrestDivider({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-4">
      <div className="h-px w-14 bg-gradient-to-r from-transparent to-gold/60 sm:w-28" />
      <div className="flex items-center gap-2.5">
        <span className="h-1.5 w-1.5 rotate-45 border border-gold/80 bg-gold/40" />
        {label && (
          <span className="text-[11px] font-semibold uppercase tracking-[0.32em] text-gold-light">
            {label}
          </span>
        )}
        <span className="h-1.5 w-1.5 rotate-45 border border-gold/80 bg-gold/40" />
      </div>
      <div className="h-px w-14 bg-gradient-to-l from-transparent to-gold/60 sm:w-28" />
    </div>
  );
}

export function OrnateCorners() {
  return (
    <>
      <span className="pointer-events-none absolute left-2 top-2 h-3 w-3 border-l border-t border-gold/55" />
      <span className="pointer-events-none absolute right-2 top-2 h-3 w-3 border-r border-t border-gold/55" />
      <span className="pointer-events-none absolute bottom-2 left-2 h-3 w-3 border-b border-l border-gold/55" />
      <span className="pointer-events-none absolute bottom-2 right-2 h-3 w-3 border-b border-r border-gold/55" />
    </>
  );
}
