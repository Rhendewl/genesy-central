import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { rotuloSessao } from "@/lib/aovivo/agenda";
import { aoVivoBasePath } from "@/lib/aovivo/host";
import { carregarPorToken, eventoPublico, nomeCurto } from "@/lib/aovivo/publico";
import { carregarRoteiro } from "@/lib/aovivo/server";
import type { Fixado } from "@/lib/aovivo/types";
import { SalaAoVivo } from "@/components/aovivo/publico/SalaAoVivo";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

type Props = { params: { token: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const ctx = await carregarPorToken(params.token);
  return { title: ctx?.evento.titulo || "Transmissão", robots: { index: false, follow: false } };
}

export default async function SalaPage({ params }: Props) {
  const ctx = await carregarPorToken(params.token);
  if (!ctx) notFound();
  const { db, evento, sessao, inscricao, estado, agoraMs } = ctx;
  const h = headers();
  const base = aoVivoBasePath(h.get("x-forwarded-host") ?? h.get("host"));

  // Depois de encerrada, quem assistiu vê a última oferta fixada.
  let oferta: Fixado | null = null;
  if (estado === "encerrada" && inscricao.entrou_em) {
    const roteiro = await carregarRoteiro(db, evento.id);
    const ultimo = [...roteiro].reverse().find((r) => r.tipo === "fixar" && r.botao_url);
    if (ultimo) oferta = { autor: ultimo.autor_nome, texto: ultimo.texto, botaoTexto: ultimo.botao_texto, botaoUrl: ultimo.botao_url };
  }

  return (
    <SalaAoVivo
      token={params.token}
      sessaoId={sessao.id}
      base={base}
      evento={eventoPublico(evento)}
      inicio={sessao.inicio}
      fim={sessao.fim}
      rotulo={rotuloSessao(sessao.inicio, agoraMs)}
      estadoInicial={estado}
      agora={new Date(agoraMs).toISOString()}
      nome={nomeCurto(inscricao.nome)}
      jaEntrou={Boolean(inscricao.entrou_em)}
      oferta={oferta}
    />
  );
}
