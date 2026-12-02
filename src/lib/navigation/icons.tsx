import type { CSSProperties } from "react";

// Ícone do Instagram no traço dos ícones lucide (o lucide 1.x não traz marcas).
export function InstagramIcon({ size = 24, strokeWidth = 2, className, style }: { size?: number | string; strokeWidth?: number | string; className?: string; style?: CSSProperties }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} style={style} aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <path d="M17.5 6.5h.01" />
    </svg>
  );
}
