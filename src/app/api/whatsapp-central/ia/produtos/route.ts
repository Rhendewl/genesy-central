import { NextRequest, NextResponse } from "next/server";
import { normalizarProduto, pendenciasDoProduto } from "@/lib/whatsapp-central/produtos";
import { erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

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
  return NextResponse.json({
    produtos: ((produtos.data ?? []) as { id: string }[]).map((l) => {
      const p = normalizarProduto(l, String(l.id));
      return { ...p, pendencias: pendenciasDoProduto(p) };
    }),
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
  const { id: _id, ...campos } = produto;
  void _id;
  return { db, ownerId, campos, id: typeof (corpo as { id?: unknown } | null)?.id === "string" ? String((corpo as { id: string }).id) : "" } as const;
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
