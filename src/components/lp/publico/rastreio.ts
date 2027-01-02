"use client";

import type { LpOrigem } from "@/lib/lp/types";

// Pixel do Meta e origem da visita (UTM) na página pública.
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

/** Evento do pixel com o mesmo id que o servidor envia (o Meta conta uma vez só). */
export function rastrear(evento: "Lead" | "Contact" | "ViewContent", eventoId?: string) {
  if (typeof window === "undefined" || !window.fbq) return;
  if (eventoId) window.fbq("track", evento, {}, { eventID: eventoId });
  else window.fbq("track", evento);
}

const CAMPOS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid"] as const;
const chave = (slug: string) => `lp-origem:${slug}`;

/** Guarda a origem da primeira chegada (a pessoa pode recarregar sem os parâmetros). */
export function guardarOrigem(slug: string) {
  try {
    if (sessionStorage.getItem(chave(slug))) return;
    const q = new URLSearchParams(window.location.search);
    const origem: LpOrigem = {};
    for (const c of CAMPOS) {
      const v = q.get(c);
      if (v) origem[c] = v.slice(0, 200);
    }
    if (document.referrer) origem.referrer = document.referrer.slice(0, 600);
    origem.url = window.location.href.split("#")[0].slice(0, 600);
    sessionStorage.setItem(chave(slug), JSON.stringify(origem));
  } catch {
    /* navegação privada: segue sem guardar */
  }
}

export function lerOrigem(slug: string): LpOrigem {
  try {
    const salvo = sessionStorage.getItem(chave(slug));
    if (salvo) return JSON.parse(salvo) as LpOrigem;
  } catch {
    /* segue com o que der para ler agora */
  }
  return { url: typeof window !== "undefined" ? window.location.href.split("#")[0].slice(0, 600) : undefined };
}

function cookie(nome: string): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${nome}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Identificadores do Meta para o servidor casar o cadastro com o clique no anúncio. */
export function idsMeta(origem: LpOrigem): { fbp: string | null; fbc: string | null } {
  const fbc = cookie("_fbc") ?? (origem.fbclid ? `fb.1.${Date.now()}.${origem.fbclid}` : null);
  return { fbp: cookie("_fbp"), fbc };
}
