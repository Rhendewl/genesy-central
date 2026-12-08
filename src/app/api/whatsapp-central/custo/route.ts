import { NextResponse } from "next/server";
import { inicioDoDiaLocal } from "@/lib/whatsapp-central/rules";
import { carregarConfig, erro, requireWaAdmin } from "@/lib/whatsapp-central/server";

export const dynamic = "force-dynamic";

const DIAS = 30;
type Categoria = "marketing" | "utilidade" | "servico";
const categoriaDe = (bruta: unknown): Categoria | null => {
  const c = String(bruta ?? "").toLowerCase();
  if (c === "marketing" || c === "marketing_lite") return "marketing";
  if (c === "utility") return "utilidade";
  if (c === "service") return "servico";
  return null;
};

/**
 * Gasto estimado: mensagens entregues que a Meta marcou como cobráveis, vezes o
 * preço informado em Contatos e regras. É estimativa; a fatura é da Meta.
 */
export async function GET() {
  const auth = await requireWaAdmin();
  if ("response" in auth) return auth.response;
  const { db, ownerId } = auth;
  const agora = new Date();
  const hoje = inicioDoDiaLocal(agora);
  const inicio = new Date(hoje.getTime() - (DIAS - 1) * 86_400_000);
  const [config, { data, error }] = await Promise.all([
    carregarConfig(db, ownerId),
    db.from("wa_mensagens").select("entregue_em, cobranca_categoria").eq("owner_id", ownerId).eq("direcao", "saida").eq("cobravel", true).gte("entregue_em", inicio.toISOString()).limit(100000),
  ]);
  if (error) return erro(error.message);
  const precos: Record<Categoria, number | null> = { marketing: config.preco_marketing, utilidade: config.preco_utilidade, servico: config.preco_servico };
  const serie = Array.from({ length: DIAS }, (_, i) => ({ dia: new Date(inicio.getTime() + i * 86_400_000 + 12 * 3600_000).toISOString().slice(0, 10), marketing: 0, utilidade: 0, servico: 0 }));
  const quantidade: Record<Categoria, number> = { marketing: 0, utilidade: 0, servico: 0 };
  let semPreco = false;
  // Mês corrente no horário de Fortaleza (UTC-3).
  const local = new Date(agora.getTime() - 3 * 3600_000);
  const inicioDoMes = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1, 3));
  const diasNoMes = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() + 1, 0)).getUTCDate();
  let mes = 0;
  for (const m of data ?? []) {
    const categoria = categoriaDe(m.cobranca_categoria);
    const quando = m.entregue_em ? new Date(String(m.entregue_em)) : null;
    if (!categoria || !quando) continue;
    const preco = precos[categoria];
    if (preco == null) semPreco = true;
    const valor = preco ?? 0;
    const i = Math.floor((quando.getTime() - inicio.getTime()) / 86_400_000);
    if (serie[i]) serie[i][categoria] += valor;
    quantidade[categoria]++;
    if (quando >= inicioDoMes) mes += valor;
  }
  const centavos = (n: number) => Math.round(n * 100) / 100;
  for (const p of serie) {
    p.marketing = centavos(p.marketing);
    p.utilidade = centavos(p.utilidade);
    p.servico = centavos(p.servico);
  }
  const total30 = serie.reduce((t, p) => t + p.marketing + p.utilidade + p.servico, 0);
  const diaDoMes = local.getUTCDate();
  return NextResponse.json({
    serie,
    quantidade,
    precos,
    sem_preco: semPreco,
    total_30_dias: centavos(total30),
    mes_ate_agora: centavos(mes),
    // Projeção simples: o ritmo do mês até hoje, mantido até o último dia.
    projecao_do_mes: centavos((mes / diaDoMes) * diasNoMes),
    modo: config.modo,
  });
}
