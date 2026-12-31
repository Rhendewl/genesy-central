"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { InstagramComposer, type EscolhaDePauta, type PostMarcado } from "@/components/marketing/instagram/InstagramComposer";
import { STUDIO_FORMATS, type InstagramStudioFormat, type StudioConnection, type StudioMedia, type StudioPost } from "@/lib/marketing/instagram-studio";
import { legendaDe, type Pauta } from "@/lib/ritmo/regras";
import { paraCampo, quando as quandoTexto } from "./api";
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
const futuroDe = (p: Pauta) => (p.publicar_em && new Date(p.publicar_em).getTime() > Date.now() + 10 * 60_000 ? paraCampo(p.publicar_em) : undefined);
const aberturaDe = (p: Pauta) => (p.tipo === "frase" ? undefined : p.aberturas[p.abertura] ?? p.aberturas[0]);

/**
 * Sem `pauta` (botão "Programar post"), a janela lista as pautas pendentes (prontas e gravadas, ainda não
 * programadas): escolher uma aplica formato, legenda, dia e hora.
 */
export function AgendarNoInstagram({ pauta, outras = [], onFechar, onAgendada }: { pauta?: Pauta; outras?: Pauta[]; onFechar: () => void; onAgendada: (quando: string, pautaId: string | null) => void }) {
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
    const dasPautas = outras.filter((p) => p.id !== pauta?.id && p.publicar_em && (p.status === "pronta" || p.status === "gravada") && new Date(p.publicar_em).getTime() > Date.now() - 864e5)
      .map((p) => ({ quando: p.publicar_em as string, titulo: p.titulo, tipo: NOME[p.tipo], estado: p.programada ? "programada" : "na fila", pronto: !!p.programada, id: p.id }));
    return [...dasPautas, ...daFila];
  }, [dados, outras, pauta?.id]);
  const escolhas = useMemo<EscolhaDePauta[] | undefined>(() => pauta ? undefined : outras
    // Entram também as marcadas como programadas: a marca pode ter sido só um toque em "Já programei", sem post na fila.
    .filter((p) => (p.status === "pronta" || p.status === "gravada") && p.tipo !== "stories")
    .sort((a, b) => Number(Boolean(a.programada)) - Number(Boolean(b.programada)) || (a.status === "gravada" ? 0 : 1) - (b.status === "gravada" ? 0 : 1) || (a.publicar_em ? Date.parse(a.publicar_em) : Infinity) - (b.publicar_em ? Date.parse(b.publicar_em) : Infinity))
    .map((p) => ({ id: p.id, titulo: p.titulo, formato: FORMATO[p.tipo], legenda: legendaDe(p), quando: futuroDe(p), abertura: aberturaDe(p), cta: ctaDoRoteiro(p.roteiro), contexto: `Da pauta · ${NOME[p.tipo]}`,
      sub: `${NOME[p.tipo]} · ${p.programada ? "marcada como programada" : p.status === "gravada" ? "gravada" : "na fila"}${p.publicar_em ? ` · ${quandoTexto(p.publicar_em).toLowerCase()}` : ""}` })), [pauta, outras]);
  if (!dados) return <div className="fixed inset-0 z-[80] grid place-items-center bg-black/30"><Loader2 className="animate-spin text-white" /></div>;
  if (!dados.connections.length) return null;
  const conta = dados.connections.find((c) => c.can_publish) ?? dados.connections[0];
  return (
    <InstagramComposer
      connections={dados.connections}
      accountId={conta.id}
      initialFormat={pauta ? FORMATO[pauta.tipo] : "reel"}
      initialDate={pauta ? futuroDe(pauta) : undefined}
      initialCaption={pauta ? legendaDe(pauta) : ""}
      titulo={pauta?.titulo}
      contexto={pauta ? `Da pauta · ${NOME[pauta.tipo]} · arraste a mídia direto na prévia` : undefined}
      abertura={pauta ? aberturaDe(pauta) : undefined}
      cta={pauta ? ctaDoRoteiro(pauta.roteiro) : undefined}
      escolhas={escolhas}
      marcados={marcados}
      media={dados.media}
      onClose={onFechar}
      onSaved={(quando, escolhaId) => onAgendada(quando ?? new Date().toISOString(), pauta?.id ?? escolhaId ?? null)}
    />
  );
}
