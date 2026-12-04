"use client";

import { useEffect } from "react";
import { guardarOrigem, iniciarPixel } from "./rastreio";

/** Liga o pixel, guarda a origem (UTM) e conta a visita uma vez por sessão. */
export function LpRastreio({ slug, pixelId }: { slug: string; pixelId: string | null }) {
  useEffect(() => {
    guardarOrigem(slug);
    iniciarPixel(pixelId);
    try {
      const chave = `lp-visita:${slug}`;
      if (sessionStorage.getItem(chave)) return;
      sessionStorage.setItem(chave, "1");
    } catch {
      /* sem sessionStorage: conta mesmo assim */
    }
    void fetch(`/api/lp/${slug}/visita`, { method: "POST", keepalive: true }).catch(() => undefined);
  }, [slug, pixelId]);
  return null;
}
