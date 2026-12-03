import { NextRequest, NextResponse } from "next/server";
import { carregarEventoDoDono, carregarRoteiro, erro, montarFeed, requireAoVivoAdmin } from "@/lib/aovivo/server";
import type { AoVivoSessao } from "@/lib/aovivo/types";

export const dynamic = "force-dynamic";
type Params = { params: { sessaoId: string } };

async function carregar(sessaoId: string) {
  const auth = await requireAoVivoAdmin();
  if ("response" in auth) return { response: auth.response } as const;
  const { db, ownerId } = auth;
  const { data: sessao } = await db.from("aovivo_sessoes").select("id, evento_id, inicio, fim").eq("id", sessaoId).maybeSingle();
  if (!sessao) return { response: erro("Sessão não encontrada", 404) } as const;
  const evento = await carregarEventoDoDono(db, ownerId, sessao.evento_id);
  if (!evento) return { response: erro("Sessão não encontrada", 404) } as const;
  return { auth, sessao: sessao as AoVivoSessao, evento } as const;
}

/** Sala de controle: números, chat (reais + programadas), perguntas e próximas ações. */
export async function GET(req: NextRequest, { params }: Params) {
  const ctx = await carregar(params.sessaoId);
  if ("response" in ctx) return ctx.response;
  const { auth, sessao, evento } = ctx;
  const { db } = auth;
  const agoraMs = Date.now();
  const desde = Number(req.nextUrl.searchParams.get("desde")) || null;
  const roteiro = await carregarRoteiro(db, evento.id);
  const [feed, { data: insc }, { data: perguntas }] = await Promise.all([
    montarFeed(db, sessao, roteiro, { agoraMs, desdeMs: desde, painel: true }),
    db.from("aovivo_inscricoes").select("entrou_em").eq("sessao_id", sessao.id).limit(20000),
    db
      .from("aovivo_mensagens")
      .select("id, inscricao_id, autor_nome, texto, resposta, respondida_em, respondida_por, created_at, aovivo_inscricoes(whatsapp)")
      .eq("sessao_id", sessao.id)
      .eq("tipo", "pergunta")
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  const decorrido = Math.floor((agoraMs - Date.parse(sessao.inicio)) / 1000);
  return NextResponse.json({
    agora: new Date(agoraMs).toISOString(),
    sessao,
    evento: { id: evento.id, titulo: evento.titulo, slug: evento.slug, apresentador_nome: evento.apresentador_nome, video_duracao_seg: evento.video_duracao_seg },
    // Modo de demonstração: a sala de controle mostra o número simulado à parte dos números reais.
    audiencia: evento.demonstracao && evento.audiencia_simulada.ativo ? evento.audiencia_simulada : null,
    numeros: {
      inscritos: insc?.length ?? 0,
      entraram: (insc ?? []).filter((i) => i.entrou_em).length,
      presentes: feed.presentes,
    },
    mensagens: feed.mensagens,
    fixado: feed.fixado,
    perguntas: (perguntas ?? []).map((p) => {
      const ins = p.aovivo_inscricoes as { whatsapp?: string } | { whatsapp?: string }[] | null;
      const whatsapp = Array.isArray(ins) ? ins[0]?.whatsapp : ins?.whatsapp;
      return {
        id: p.id,
        autor: p.autor_nome,
        texto: p.texto,
        resposta: p.resposta,
        respondida_por: p.respondida_por,
        em: p.created_at,
        whatsapp: whatsapp ?? null,
      };
    }),
    proximas: roteiro.filter((r) => r.segundo > decorrido).slice(0, 4),
  });
}

/** Mensagem ao vivo no chat ou resposta pública a uma pergunta. */
export async function POST(req: NextRequest, { params }: Params) {
  const ctx = await carregar(params.sessaoId);
  if ("response" in ctx) return ctx.response;
  const { auth, sessao, evento } = ctx;
  const { db, nome } = auth;
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return erro("Corpo inválido", 400);

  if (body.acao === "responder") {
    const resposta = typeof body.resposta === "string" ? body.resposta.trim().slice(0, 1000) : "";
    if (!resposta) return erro("Escreva a resposta", 400);
    const { error } = await db
      .from("aovivo_mensagens")
      .update({ resposta, respondida_em: new Date().toISOString(), respondida_por: nome })
      .eq("id", String(body.perguntaId ?? ""))
      .eq("sessao_id", sessao.id)
      .eq("tipo", "pergunta");
    if (error) return erro(error.message);
    return NextResponse.json({ ok: true });
  }

  const texto = typeof body.texto === "string" ? body.texto.trim().slice(0, 500) : "";
  if (!texto) return erro("Escreva a mensagem", 400);
  const comoApresentador = body.como === "apresentador";
  const { error } = await db.from("aovivo_mensagens").insert({
    sessao_id: sessao.id,
    tipo: "chat",
    autor_nome: comoApresentador ? evento.apresentador_nome || "Apresentador" : nome,
    autor_tipo: comoApresentador ? "apresentador" : "equipe",
    selo: comoApresentador ? "Apresentador" : "Equipe",
    texto,
  });
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
