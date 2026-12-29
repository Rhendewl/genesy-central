"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { InstagramComposer } from "@/components/marketing/instagram/InstagramComposer";
import type { InstagramStudioFormat, StudioConnection } from "@/lib/marketing/instagram-studio";
import type { Pauta } from "@/lib/ritmo/regras";
import { paraCampo } from "./api";
import "@/components/marketing/instagram/instagram-studio.css";

const FORMATO: Record<Pauta["tipo"], InstagramStudioFormat> = { reel: "reel", carrossel: "carousel", frase: "image", stories: "story" };

/**
 * Sobe a mídia da pauta e agenda no Instagram pela API (o mesmo envio da antiga Central do
 * Instagram). Agendado, a pauta fica "programada" e vai pra "No ar" sozinha no horário.
 */
export function AgendarNoInstagram({ pauta, onFechar, onAgendada }: { pauta: Pauta; onFechar: () => void; onAgendada: (quando: string) => void }) {
  const [contas, setContas] = useState<StudioConnection[] | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/marketing/instagram/studio", { cache: "no-store" }).then((r) => r.json()).then((d: { connections?: StudioConnection[] }) => { if (vivo) setContas(d.connections ?? []); }).catch(() => { if (vivo) setContas([]); });
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (contas && !contas.length) { toast.error("Conecte o Instagram em Marketing › Integrações pra agendar daqui."); onFechar(); }
  }, [contas, onFechar]);
  if (!contas) return <div className="fixed inset-0 z-[80] grid place-items-center bg-black/30"><Loader2 className="animate-spin text-white" /></div>;
  if (!contas.length) return null;
  const conta = contas.find((c) => c.can_publish) ?? contas[0];
  const futuro = pauta.publicar_em && new Date(pauta.publicar_em).getTime() > Date.now() + 10 * 60_000 ? paraCampo(pauta.publicar_em) : undefined;
  return (
    <InstagramComposer
      connections={contas}
      accountId={conta.id}
      initialFormat={FORMATO[pauta.tipo]}
      initialDate={futuro}
      initialCaption={pauta.tipo === "frase" ? pauta.roteiro : ""}
      onClose={onFechar}
      onSaved={(quando) => onAgendada(quando ?? new Date().toISOString())}
    />
  );
}
