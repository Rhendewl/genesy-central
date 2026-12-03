"use client";

// Pixel do Meta na página pública (só se o evento tiver o ID configurado).
type Fbq = ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const iniciados = new Set<string>();

export function iniciarPixel(id: string | null | undefined) {
  if (!id || typeof window === "undefined" || iniciados.has(id)) return;
  iniciados.add(id);
  if (!window.fbq) {
    const fbq: Fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue!.push(args);
    } as Fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq = fbq;
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
  }
  window.fbq("init", id);
  window.fbq("track", "PageView");
}

export function rastrear(evento: "Lead" | "ViewContent" | "InitiateCheckout", dados?: Record<string, unknown>) {
  if (typeof window !== "undefined" && window.fbq) window.fbq("track", evento, dados ?? {});
}
