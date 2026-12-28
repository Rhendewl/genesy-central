import { NextRequest, NextResponse } from "next/server";
import { submeterModelo } from "@/lib/whatsapp-central/engine";
import { problemasDoModelo } from "@/lib/whatsapp-central/meta";
import { avisosDoProduto, normalizarLembretes, normalizarProduto, pendenciasDoProduto, quandoDoLembrete, type WaLembrete } from "@/lib/whatsapp-central/produtos";
import { erro, requireWaAdmin, type WaDb } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

const MAX_PRODUTOS = 12;

/** Produtos que a IA vende além do serviço mensal, e as agendas disponíveis para eles. */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const [produtos, agendas] = await Promise.all([
    db.from("wa_ia_produtos").select("*").eq("owner_id", ownerId).order("created_at"),
    db.from("wa_agendas").select("id, nome, google_email, erro").eq("owner_id", ownerId).order("created_at"),
  ]);
  if (produtos.error) return NextResponse.json({ produtos: [], agendas: [], pronto: false });
  const lista = ((produtos.data ?? []) as { id: string }[]).map((l) => normalizarProduto(l, String(l.id)));
  // A situação de cada lembrete na Meta (o modelo que deixa ele sair com a janela de 24h fechada).
  const modeloIds = lista.flatMap((p) => p.lembretes.map((l) => l.modelo_id)).filter((id): id is string => Boolean(id));
  const modelos = new Map<string, { status: string; motivo_recusa: string | null }>();
  if (modeloIds.length) {
    const { data } = await db.from("wa_modelos").select("id, status, motivo_recusa").eq("owner_id", ownerId).in("id", modeloIds);
    for (const m of data ?? []) modelos.set(String(m.id), { status: String(m.status), motivo_recusa: (m.motivo_recusa as string | null) ?? null });
  }
  return NextResponse.json({
    produtos: lista.map((p) => ({
      ...p,
      lembretes: p.lembretes.map((l) => ({ ...l, modelo_status: (l.modelo_id && modelos.get(l.modelo_id)?.status) || null, modelo_motivo: (l.modelo_id && modelos.get(l.modelo_id)?.motivo_recusa) || null })),
      pendencias: pendenciasDoProduto(p),
      avisos: avisosDoProduto(p),
    })),
    agendas: agendas.data ?? [],
    pronto: true,
  });
}

async function conferir(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return { resposta: auth.response } as const;
  const corpo = await req.json().catch(() => null);
  const produto = normalizarProduto(corpo);
  if (!produto.nome) return { resposta: erro("Dê um nome ao produto", 400) } as const;
  if (/^servi[cç]o( mensal)?$/i.test(produto.nome)) return { resposta: erro('"Serviço" é o nome da linha padrão. Escolha outro nome.', 400) } as const;
  const { db, ownerId } = auth;
  if (produto.agenda_id) {
    const { data } = await db.from("wa_agendas").select("id").eq("id", produto.agenda_id).eq("owner_id", ownerId).maybeSingle();
    if (!data) return { resposta: erro("A agenda escolhida não está mais conectada", 400) } as const;
  }
  if (produto.agenda_ativa) {
    if (!Object.values(produto.horarios).some(Boolean)) return { resposta: erro("Defina ao menos um dia com horário para este produto", 400) } as const;
    const consulta = db.from("wa_agendas").select("id", { count: "exact", head: true }).eq("owner_id", ownerId);
    const { count } = await (produto.agenda_id ? consulta.eq("id", produto.agenda_id) : consulta.eq("recebe_reunioes", true));
    if (!count) return { resposta: erro("Para a IA marcar sozinha, conecte uma agenda na aba Agenda e escolha ela aqui", 400) } as const;
  }
  if (produto.stage_agendado_id) {
    const { data } = await db.from("crm_stages").select("id, is_won, is_lost").eq("id", produto.stage_agendado_id).eq("user_id", ownerId).eq("is_active", true).maybeSingle();
    if (!data || data.is_won || data.is_lost) return { resposta: erro("Escolha uma etapa válida para depois de marcar", 400) } as const;
  }
  for (const l of produto.lembretes) {
    const problema = problemasDoModelo(l.corpo, false)[0];
    if (problema) return { resposta: erro(`Lembrete de ${quandoDoLembrete(l.minutos_antes)}: ${problema}`, 400) } as const;
  }
  const id = typeof (corpo as { id?: unknown } | null)?.id === "string" ? String((corpo as { id: string }).id) : "";
  // O modelo de cada lembrete vem do que está salvo, nunca do pedido. Texto alterado: o modelo volta a rascunho até ser reenviado.
  const { data: salvo } = id ? await db.from("wa_ia_produtos").select("lembretes").eq("id", id).eq("owner_id", ownerId).maybeSingle() : { data: null };
  const antigos = normalizarLembretes(salvo?.lembretes);
  const lembretes: WaLembrete[] = [];
  for (const l of produto.lembretes) {
    const antigo = antigos.find((a) => a.minutos_antes === l.minutos_antes);
    if (antigo?.modelo_id && antigo.corpo !== l.corpo) await db.from("wa_modelos").update({ corpo: l.corpo, status: "rascunho", motivo_recusa: null }).eq("id", antigo.modelo_id).eq("owner_id", ownerId);
    lembretes.push({ ...l, modelo_id: antigo?.modelo_id ?? null });
  }
  // Lembrete removido: o modelo dele sai da lista (na Meta ele pode ser apagado pela aba Modelos antes disso).
  const sobrando = antigos.filter((a) => a.modelo_id && !lembretes.some((l) => l.modelo_id === a.modelo_id)).map((a) => a.modelo_id as string);
  if (sobrando.length) await db.from("wa_modelos").delete().eq("owner_id", ownerId).in("id", sobrando).in("status", ["rascunho", "recusado"]);
  const { id: _id, ...campos } = { ...produto, lembretes };
  void _id;
  return { db, ownerId, campos, id } as const;
}

/**
 * Envia os lembretes do produto para aprovação da Meta, como modelos de utilidade.
 * Sem modelo aprovado, o lembrete só chega a quem escreveu nas últimas 24 horas.
 */
async function enviarLembretes(db: WaDb, ownerId: string, id: string) {
  const { data: linha } = await db.from("wa_ia_produtos").select("*").eq("id", id).eq("owner_id", ownerId).maybeSingle();
  if (!linha) return erro("Produto não encontrado", 404);
  const produto = normalizarProduto(linha, id);
  if (!produto.lembretes.length) return erro("Este produto não tem lembretes", 400);
  const avisos: string[] = [];
  const lembretes: WaLembrete[] = [];
  let enviados = 0;
  for (const l of produto.lembretes) {
    const nome = `Lembrete ${produto.nome}: ${quandoDoLembrete(l.minutos_antes)}`.slice(0, 120);
    const { data: atual } = l.modelo_id ? await db.from("wa_modelos").select("id, status, corpo").eq("id", l.modelo_id).eq("owner_id", ownerId).maybeSingle() : { data: null };
    let modeloId = atual ? String(atual.id) : null;
    // Já em análise ou aprovado com este mesmo texto: nada a reenviar.
    if (atual && atual.corpo === l.corpo && (atual.status === "em_analise" || atual.status === "aprovado")) {
      lembretes.push({ ...l, modelo_id: modeloId });
      continue;
    }
    if (modeloId) await db.from("wa_modelos").update({ nome, corpo: l.corpo, categoria: "utilidade", status: "em_analise", motivo_recusa: null }).eq("id", modeloId);
    else {
      const { data: novo, error } = await db.from("wa_modelos").insert({ owner_id: ownerId, nome, categoria: "utilidade", corpo: l.corpo, status: "em_analise", origem: "produto" }).select("id").single();
      if (error) return erro(error.message);
      modeloId = String(novo.id);
    }
    const envio = await submeterModelo(db, ownerId, modeloId);
    if (envio.enviado) enviados++;
    else avisos.push(`${quandoDoLembrete(l.minutos_antes)}: ${envio.erro ?? "no modo simulação nada é enviado à Meta"}`);
    lembretes.push({ ...l, modelo_id: modeloId });
  }
  const { error } = await db.from("wa_ia_produtos").update({ lembretes, updated_at: new Date().toISOString() }).eq("id", id).eq("owner_id", ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ enviados, avisos });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const corpo = (await req.json().catch(() => null)) as { id?: unknown; acao?: unknown } | null;
  if (corpo?.acao !== "enviar_lembretes" || typeof corpo.id !== "string") return erro("Ação desconhecida", 400);
  return enviarLembretes(auth.db, auth.ownerId, corpo.id);
}

export async function POST(req: NextRequest) {
  const r = await conferir(req);
  if ("resposta" in r) return r.resposta;
  const { count } = await r.db.from("wa_ia_produtos").select("id", { count: "exact", head: true }).eq("owner_id", r.ownerId);
  if ((count ?? 0) >= MAX_PRODUTOS) return erro(`O limite é de ${MAX_PRODUTOS} produtos`, 400);
  const { data, error } = await r.db.from("wa_ia_produtos").insert({ owner_id: r.ownerId, ...r.campos }).select("id").single();
  if (error) return erro(error.message);
  return NextResponse.json({ id: data.id });
}

export async function PUT(req: NextRequest) {
  const r = await conferir(req);
  if ("resposta" in r) return r.resposta;
  if (!r.id) return erro("Produto não encontrado", 404);
  const { error } = await r.db.from("wa_ia_produtos").update({ ...r.campos, updated_at: new Date().toISOString() }).eq("id", r.id).eq("owner_id", r.ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ id: r.id });
}

/** Remove o produto. Contatos e disparos que apontavam para ele voltam à linha do serviço. */
export async function DELETE(req: NextRequest) {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { error } = await auth.db.from("wa_ia_produtos").delete().eq("id", req.nextUrl.searchParams.get("id") ?? "").eq("owner_id", auth.ownerId);
  if (error) return erro(error.message);
  return NextResponse.json({ ok: true });
}
