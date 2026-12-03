import { NextRequest, NextResponse } from "next/server";
import { listaPalavras, temPalavraBloqueada } from "@/lib/aovivo/moderacao";
import { carregarRoteiro, montarFeed, notaNoLead } from "@/lib/aovivo/server";
import { carregarPorToken, nomeCurto } from "@/lib/aovivo/publico";

export const dynamic = "force-dynamic";
type Params = { params: { token: string } };

const sem_cache = { "Cache-Control": "no-store" };

/**
 * Atualização da sala (a cada poucos segundos): estado, chat, oferta fixada,
 * quantas pessoas estão na sala e perguntas respondidas. Também marca presença.
 */
export async function GET(req: NextRequest, { params }: Params) {
  const ctx = await carregarPorToken(params.token);
  if (!ctx) return NextResponse.json({ error: "Link inválido" }, { status: 404, headers: sem_cache });
  const { db, inscricao, sessao, estado, agoraMs } = ctx;
  if (estado !== "sala") return NextResponse.json({ estado, agora: new Date(agoraMs).toISOString() }, { headers: sem_cache });

  // Presença e até onde assistiu: grava no máximo a cada 20 s por pessoa.
  const agoraIso = new Date(agoraMs).toISOString();
  const decorridoSeg = Math.max(0, Math.floor((agoraMs - Date.parse(sessao.inicio)) / 1000));
  const assistiu = Math.max(inscricao.assistiu_ate_seg ?? 0, decorridoSeg);
  if (!inscricao.entrou_em) {
    await db.from("aovivo_inscricoes").update({ entrou_em: agoraIso, ultimo_ping: agoraIso, assistiu_ate_seg: assistiu }).eq("id", inscricao.id).is("entrou_em", null);
  } else if (!inscricao.ultimo_ping || agoraMs - Date.parse(inscricao.ultimo_ping) > 20_000) {
    await db.from("aovivo_inscricoes").update({ ultimo_ping: agoraIso, assistiu_ate_seg: assistiu }).eq("id", inscricao.id);
  }

  const desde = Number(req.nextUrl.searchParams.get("desde")) || null;
  const roteiro = await carregarRoteiro(db, sessao.evento_id);
  const [feed, { data: perguntas }] = await Promise.all([
    montarFeed(db, sessao, roteiro, { agoraMs, desdeMs: desde, inscricaoId: inscricao.id }),
    db
      .from("aovivo_mensagens")
      .select("id, inscricao_id, autor_nome, texto, resposta, respondida_por, created_at")
      .eq("sessao_id", sessao.id)
      .eq("tipo", "pergunta")
      .or(`inscricao_id.eq.${inscricao.id},resposta.not.is.null`)
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  let pessoas: string[] | undefined;
  if (req.nextUrl.searchParams.get("pessoas") === "1") {
    const decorrido = Math.floor((agoraMs - Date.parse(sessao.inicio)) / 1000);
    const { data: presentes } = await db
      .from("aovivo_inscricoes")
      .select("nome")
      .eq("sessao_id", sessao.id)
      .gt("ultimo_ping", new Date(agoraMs - 45_000).toISOString())
      .order("entrou_em")
      .limit(300);
    const equipe = Array.from(new Set(roteiro.filter((r) => r.autor_tipo === "membro" && r.segundo <= decorrido).map((r) => nomeCurto(r.autor_nome))));
    pessoas = [...equipe, ...(presentes ?? []).map((p) => nomeCurto(String(p.nome)))];
  }

  return NextResponse.json(
    {
      estado,
      agora: agoraIso,
      mensagens: feed.mensagens,
      fixado: feed.fixado,
      // Equipe que já apareceu no chat também conta como presente.
      presentes: feed.presentes,
      pessoas,
      perguntas: (perguntas ?? []).map((p) => ({
        id: p.id,
        autor: nomeCurto(String(p.autor_nome)),
        texto: p.texto,
        resposta: p.resposta,
        respondida_por: p.respondida_por,
        minha: p.inscricao_id === inscricao.id,
      })),
    },
    { headers: sem_cache },
  );
}

/** Mensagem no chat ou pergunta para a equipe. */
export async function POST(req: NextRequest, { params }: Params) {
  const ctx = await carregarPorToken(params.token);
  if (!ctx) return NextResponse.json({ error: "Link inválido" }, { status: 404 });
  const { db, inscricao, sessao, estado, agoraMs } = ctx;
  if (estado !== "sala") return NextResponse.json({ error: "A sessão não está no ar" }, { status: 409 });
  const body = (await req.json().catch(() => null)) as { tipo?: string; texto?: string } | null;
  const texto = (body?.texto ?? "").trim().replace(/\s+/g, " ").slice(0, 300);
  if (!texto) return NextResponse.json({ error: "Escreva a mensagem" }, { status: 400 });
  const tipo = body?.tipo === "pergunta" ? "pergunta" : "chat";

  // Uma mensagem a cada 2 segundos por pessoa.
  const { data: ultima } = await db
    .from("aovivo_mensagens")
    .select("created_at")
    .eq("inscricao_id", inscricao.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (ultima && agoraMs - Date.parse(ultima.created_at) < 2000) {
    return NextResponse.json({ error: "Espere um instante antes de enviar de novo" }, { status: 429 });
  }

  const { data, error } = await db
    .from("aovivo_mensagens")
    .insert({
      sessao_id: sessao.id,
      inscricao_id: inscricao.id,
      tipo,
      autor_nome: nomeCurto(inscricao.nome),
      autor_tipo: "participante",
      texto,
      // Para quem enviou, parece enviada normalmente; os outros não veem.
      oculta: tipo === "chat" && temPalavraBloqueada(texto, listaPalavras(ctx.evento.palavras_bloqueadas)),
    })
    .select("id, created_at, autor_nome")
    .single();
  if (error) return NextResponse.json({ error: "Não foi possível enviar" }, { status: 500 });
  if (tipo === "pergunta") await notaNoLead(db, ctx.evento.owner_id, inscricao.crm_lead_id, `Pergunta na transmissão “${ctx.evento.titulo}”:\n${texto}`);
  return NextResponse.json({ mensagem: { id: data.id, autor: data.autor_nome, selo: null, texto, em: data.created_at, minha: true } });
}
