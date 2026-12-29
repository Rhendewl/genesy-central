"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { InstagramComposer, type PostMarcado } from "@/components/marketing/instagram/InstagramComposer";
import { STUDIO_FORMATS, type InstagramStudioFormat, type StudioConnection, type StudioMedia, type StudioPost } from "@/lib/marketing/instagram-studio";
import type { Pauta } from "@/lib/ritmo/regras";
import { paraCampo } from "./api";
import "@/components/marketing/instagram/instagram-studio.css";

const FORMATO: Record<Pauta["tipo"], InstagramStudioFormat> = { reel: "reel", carrossel: "carousel", frase: "image", stories: "story" };
const NOME: Record<Pauta["tipo"], string> = { reel: "Reel", carrossel: "Carrossel", frase: "Frase", stories: "Stories" };

/** Última linha do roteiro que chama pra ação (comenta, manda, chama…), pra virar o CTA da legenda. */
function ctaDoRoteiro(roteiro: string) {
  const frases = roteiro.split(/\n+|(?<=[.!?])\s+/).map((f) => f.trim()).filter(Boolean);
  return [...frases].reverse().find((f) => /\b(comenta|comente|manda|mande|chama|me conta|salva|compartilha|link)\b/i.test(f));
}

/**
 * Sobe a mídia da pauta e agenda no Instagram pela API. Agendado, a pauta fica "programada" e
 * vai pra "No ar" sozinha no horário. Os dias que já têm post (pautas marcadas e a fila do
 * Instagram) aparecem com um ponto verde.
 */
export function AgendarNoInstagram({ pauta, outras = [], onFechar, onAgendada }: { pauta: Pauta; outras?: Pauta[]; onFechar: () => void; onAgendada: (quando: string) => void }) {
  const [dados, setDados] = useState<{ connections: StudioConnection[]; posts: StudioPost[]; media: StudioMedia[] } | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/marketing/instagram/studio", { cache: "no-store" }).then((r) => r.json())
      .then((d: { connections?: StudioConnection[]; posts?: StudioPost[]; media?: StudioMedia[] }) => { if (vivo) setDados({ connections: d.connections ?? [], posts: d.posts ?? [], media: d.media ?? [] }); })
      .catch(() => { if (vivo) setDados({ connections: [], posts: [], media: [] }); });
    return () => { vivo = false; };
  }, []);
  useEffect(() => {
    if (dados && !dados.connections.length) { toast.error("Conecte o Instagram em Marketing › Integrações pra agendar daqui."); onFechar(); }
  }, [dados, onFechar]);
  const marcados = useMemo<PostMarcado[]>(() => {
    if (!dados) return [];
    const daFila = dados.posts.filter((p) => ["scheduled", "publishing"].includes(p.status) && p.scheduled_at)
      .map((p) => ({ quando: p.scheduled_at, titulo: (p.caption || "sem legenda").split("\n")[0].slice(0, 48), tipo: STUDIO_FORMATS[p.format] ?? "Post", estado: "agendado no Instagram", pronto: true }));
    const dasPautas = outras.filter((p) => p.id !== pauta.id && p.publicar_em && (p.status === "pronta" || p.status === "gravada") && new Date(p.publicar_em).getTime() > Date.now() - 864e5)
      .map((p) => ({ quando: p.publicar_em as string, titulo: p.titulo, tipo: NOME[p.tipo], estado: p.programada ? "programada" : "na fila", pronto: !!p.programada }));
    return [...dasPautas, ...daFila];
  }, [dados, outras, pauta.id]);
  if (!dados) return <div className="fixed inset-0 z-[80] grid place-items-center bg-black/30"><Loader2 className="animate-spin text-white" /></div>;
  if (!dados.connections.length) return null;
  const conta = dados.connections.find((c) => c.can_publish) ?? dados.connections[0];
  const futuro = pauta.publicar_em && new Date(pauta.publicar_em).getTime() > Date.now() + 10 * 60_000 ? paraCampo(pauta.publicar_em) : undefined;
  const abertura = pauta.aberturas[pauta.abertura] ?? pauta.aberturas[0];
  return (
    <InstagramComposer
      connections={dados.connections}
      accountId={conta.id}
      initialFormat={FORMATO[pauta.tipo]}
      initialDate={futuro}
      initialCaption={pauta.tipo === "frase" ? pauta.roteiro : ""}
      titulo={pauta.titulo}
      contexto={`Da pauta · ${NOME[pauta.tipo]} · arraste a mídia direto na prévia`}
      abertura={pauta.tipo === "frase" ? undefined : abertura}
      cta={ctaDoRoteiro(pauta.roteiro)}
      marcados={marcados}
      media={dados.media}
      onClose={onFechar}
      onSaved={(quando) => onAgendada(quando ?? new Date().toISOString())}
    />
  );
}
