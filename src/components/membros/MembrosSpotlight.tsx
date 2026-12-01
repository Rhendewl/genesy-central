"use client";

import { useRef } from "react";

/** Card com brilho suave que acompanha o mouse (e realça o contorno perto dele). */
export function MembrosSpotlight({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  function mover(event: React.PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${event.clientX - rect.left}px`);
    el.style.setProperty("--my", `${event.clientY - rect.top}px`);
  }

  return (
    <div ref={ref} onPointerMove={mover} className={`mb-spotlight ${className}`}>
      <span className="mb-spotlight-glow" aria-hidden="true" />
      <span className="mb-spotlight-edge" aria-hidden="true" />
      {children}
    </div>
  );
}
