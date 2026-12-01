/** Check verde; com `animar`, ele "salta", desenha o traço e solta um anel de luz. */
export function MembrosCheck({ size = 18, animar = false, className = "" }: { size?: number; animar?: boolean; className?: string }) {
  return (
    <span
      className={`mb-check ${animar ? "mb-check-animar" : ""} ${className}`}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} fill="none">
        <path d="M5 12.5l4.2 4.2L19 7" stroke="currentColor" strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" pathLength={1} />
      </svg>
    </span>
  );
}
