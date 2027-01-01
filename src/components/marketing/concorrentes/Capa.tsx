"use client";

import { useEffect, useState } from "react";
import { safeMediaPreview } from "@/lib/marketing/competitor-domain";
import { nomeDoFormato, type PostLido } from "@/lib/marketing/competitor-insights";

/** Prévia do post; quando a Meta não manda imagem (ou o endereço venceu), a primeira linha da legenda. */
export function Capa({ lido, grande = false }: { lido: PostLido; grande?: boolean }) {
  const url = safeMediaPreview(lido.post.preview_url);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => setFalhou(false), [url]);
  return (
    <div className="cc-capa" data-grande={grande || undefined}>
      {url && !falhou
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFalhou(true)} />
        : <p>{lido.gancho}</p>}
      <span className="cc-formato" data-tipo={lido.post.media_type}>{nomeDoFormato(lido.post.media_type)}</span>
    </div>
  );
}
