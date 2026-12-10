// ─────────────────────────────────────────────────────────────────────────────
// Inteligência Imobiliária — agregações puras (sem banco).
//
// A rota /api/marketing/inteligencia busca as linhas e chama estas funções;
// os testes ficam em __tests__/agregacao.test.ts.
// ─────────────────────────────────────────────────────────────────────────────

import {
  CANAIS, ESTAGIOS, FINALIDADES, MOTIVOS, PAGAMENTOS, TIPOLOGIAS, chaveLugar, rotuloDe,
  type CamposInteligenciaVenda, type OpcaoCampo,
} from "./campos-venda";
import type { ResumoCriativos } from "./criativos";

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

// ── Mercado ──────────────────────────────────────────────────────────────────

export interface LinhaIndicador {
  city: string;
  neighborhood: string | null;
  metric: string;
  dimension: string | null;
  value: number | string;
  unit: string;
  reference_month: string;
  period_label: string | null;
  source: string;
  source_label: string;
  source_url: string | null;
  notes: string | null;
}

export interface Indicador { valor: number; periodo: string; fonte: string; url: string | null; nota: string | null }

export interface BairroMercado {
  nome: string;
  chave: string;
  cidade: string;
  m2: number | null;
  valorizacao: number | null;
  unidades: number | null;
  periodoPreco: string | null;
  periodoVendas: string | null;
}

export interface Mercado {
  joaoPessoa: { m2: Indicador | null; valorizacao: Indicador | null; unidades: Indicador | null; vgv: Indicador | null; historico: Array<{ mes: string; rotulo: string; valor: number }> };
  cabedelo: { unidades: Indicador | null; vgv: Indicador | null };
  bairros: BairroMercado[];
  participacoes: Array<{ metrica: string; dimensao: string; cidade: string; valor: number; periodo: string; fonte: string; nota: string | null }>;
  destaques: Array<{ metrica: string; cidade: string; valor: number; periodo: string; fonte: string; nota: string | null }>;
  fontes: Array<{ rotulo: string; url: string | null; periodos: string[] }>;
}

const indicador = (row: LinhaIndicador): Indicador => ({ valor: Number(row.value), periodo: row.period_label ?? row.reference_month.slice(0, 7), fonte: row.source_label, url: row.source_url, nota: row.notes });

/** Mais recente primeiro. */
const porMes = (a: LinhaIndicador, b: LinhaIndicador) => b.reference_month.localeCompare(a.reference_month);

export function montarMercado(rows: LinhaIndicador[]): Mercado {
  const ordenadas = [...rows].sort(porMes);
  const ultimo = (cidade: string, metric: string, bairro: string | null = null) =>
    ordenadas.find((r) => r.city === cidade && r.metric === metric && (r.neighborhood ?? null) === bairro && !r.dimension) ?? null;

  const historico = ordenadas
    .filter((r) => r.city === "João Pessoa" && r.metric === "m2_anunciado" && !r.neighborhood)
    .map((r) => ({ mes: r.reference_month.slice(0, 7), rotulo: r.period_label ?? r.reference_month.slice(0, 7), valor: Number(r.value) }))
    .sort((a, b) => a.mes.localeCompare(b.mes));

  const bairros = new Map<string, BairroMercado>();
  for (const r of ordenadas) {
    if (!r.neighborhood || r.dimension) continue;
    const chave = chaveLugar(r.neighborhood);
    const atual = bairros.get(chave) ?? { nome: r.neighborhood, chave, cidade: r.city, m2: null, valorizacao: null, unidades: null, periodoPreco: null, periodoVendas: null };
    if (r.metric === "m2_anunciado" && atual.m2 === null) { atual.m2 = Number(r.value); atual.periodoPreco = r.period_label; }
    if (r.metric === "valorizacao_12m" && atual.valorizacao === null) atual.valorizacao = Number(r.value);
    if (r.metric === "unidades_vendidas" && atual.unidades === null) { atual.unidades = Number(r.value); atual.periodoVendas = r.period_label; }
    bairros.set(chave, atual);
  }

  const vistas = new Set<string>();
  const participacoes = ordenadas.filter((r) => r.metric.startsWith("participacao_") && r.dimension).filter((r) => {
    const k = `${r.city}|${r.metric}|${r.dimension}`;
    if (vistas.has(k)) return false;
    vistas.add(k);
    return true;
  }).map((r) => ({ metrica: r.metric, dimensao: r.dimension!, cidade: r.city, valor: Number(r.value), periodo: r.period_label ?? r.reference_month.slice(0, 7), fonte: r.source_label, nota: r.notes }));

  const conhecidas = new Set(["m2_anunciado", "valorizacao_12m", "unidades_vendidas", "vgv"]);
  const destaques = ordenadas.filter((r) => !conhecidas.has(r.metric) && !r.metric.startsWith("participacao_"))
    .map((r) => ({ metrica: r.metric, cidade: r.city, valor: Number(r.value), periodo: r.period_label ?? r.reference_month.slice(0, 7), fonte: r.source_label, nota: r.notes }));

  const fontes = new Map<string, { rotulo: string; url: string | null; periodos: Set<string> }>();
  for (const r of ordenadas) {
    const k = `${r.source_label}|${r.source_url ?? ""}`;
    const f = fontes.get(k) ?? { rotulo: r.source_label, url: r.source_url, periodos: new Set<string>() };
    f.periodos.add(r.period_label ?? r.reference_month.slice(0, 7));
    fontes.set(k, f);
  }

  const ind = (row: LinhaIndicador | null) => (row ? indicador(row) : null);
  return {
    joaoPessoa: {
      m2: ind(ultimo("João Pessoa", "m2_anunciado")),
      valorizacao: ind(ultimo("João Pessoa", "valorizacao_12m")),
      unidades: ind(ultimo("João Pessoa", "unidades_vendidas")),
      vgv: ind(ultimo("João Pessoa", "vgv")),
      historico,
    },
    cabedelo: { unidades: ind(ultimo("Cabedelo", "unidades_vendidas")), vgv: ind(ultimo("Cabedelo", "vgv")) },
    bairros: Array.from(bairros.values()),
    participacoes,
    destaques,
    fontes: Array.from(fontes.values()).map((f) => ({ rotulo: f.rotulo, url: f.url, periodos: Array.from(f.periodos) })),
  };
}

/**
 * Temperatura de 0 a 100 por bairro: valorização em 12 meses (percentil entre os
 * bairros com preço) + bônus para os 3 que mais vendem + bônus de demanda da
 * Genesy (vendas registradas no VGV). Bairro sem preço fica sem temperatura.
 */
export function temperaturaBairros(bairros: BairroMercado[], vendasGenesy: Map<string, number> = new Map()): Map<string, number> {
  const comPreco = bairros.filter((b) => b.valorizacao !== null).sort((a, b) => a.valorizacao! - b.valorizacao!);
  const top3 = new Set([...bairros].filter((b) => b.unidades !== null).sort((a, b) => b.unidades! - a.unidades!).slice(0, 3).map((b) => b.chave));
  const maxGenesy = Math.max(0, ...Array.from(vendasGenesy.values()));
  const out = new Map<string, number>();
  comPreco.forEach((b, i) => {
    const base = comPreco.length > 1 ? (i / (comPreco.length - 1)) * 100 : 50;
    const bonusVendas = top3.has(b.chave) ? 15 : 0;
    const bonusGenesy = maxGenesy > 0 ? ((vendasGenesy.get(b.chave) ?? 0) / maxGenesy) * 10 : 0;
    out.set(b.chave, Math.round(Math.min(100, base + bonusVendas + bonusGenesy)));
  });
  return out;
}

// ── VGV dos clientes ─────────────────────────────────────────────────────────

export type VendaInteligencia = Partial<CamposInteligenciaVenda> & { sale_value: number | string; sale_date: string };

export interface Contagem { chave: string; rotulo: string; vendas: number; vgv: number; pct: number }

export interface ResumoVgv {
  totalVendas: number;
  comDados: number;
  vgvTotal: number;
  ticketMedio: number | null;
  idadeMedia: number | null;
  porTipologia: Contagem[];
  porEstagio: Contagem[];
  porFinalidade: Contagem[];
  porPagamento: Contagem[];
  porCanal: Contagem[];
  porMotivo: Contagem[];
  origem: Contagem[];
  porUf: Contagem[];
  porBairro: Array<Contagem & { cidade: string; m2Medio: number | null }>;
}

function contar<T extends string>(vendas: VendaInteligencia[], pegar: (v: VendaInteligencia) => T | null | undefined, opcoes?: ReadonlyArray<OpcaoCampo>): Contagem[] {
  const mapa = new Map<string, { vendas: number; vgv: number }>();
  let total = 0;
  for (const v of vendas) {
    const k = pegar(v);
    if (!k) continue;
    total += 1;
    const atual = mapa.get(k) ?? { vendas: 0, vgv: 0 };
    atual.vendas += 1;
    atual.vgv += Number(v.sale_value) || 0;
    mapa.set(k, atual);
  }
  return Array.from(mapa.entries())
    .map(([chave, c]) => ({ chave, rotulo: (opcoes ? rotuloDe(opcoes, chave) : null) ?? chave, vendas: c.vendas, vgv: r2(c.vgv), pct: total ? r1((c.vendas / total) * 100) : 0 }))
    .sort((a, b) => b.vendas - a.vendas || b.vgv - a.vgv);
}

const NOMES_DO_BRASIL = new Set(["brasil", "brazil", "br"]);

export function origemDoComprador(v: Pick<CamposInteligenciaVenda, "buyer_state" | "buyer_country" | "buyer_city">) {
  const pais = (v.buyer_country ?? "").trim().toLowerCase();
  if (pais && !NOMES_DO_BRASIL.has(pais)) return "exterior";
  if (v.buyer_state === "PB") return "paraiba";
  if (v.buyer_state) return "outros_estados";
  return null;
}

const ORIGENS: OpcaoCampo[] = [{ value: "paraiba", label: "Paraíba" }, { value: "outros_estados", label: "Outros estados" }, { value: "exterior", label: "Exterior" }];

export function resumirVgv(vendas: VendaInteligencia[]): ResumoVgv {
  const temDado = (v: VendaInteligencia) => Boolean(v.property_type || v.neighborhood || v.purchase_purpose || v.payment_method || v.lead_channel || v.buyer_state || v.buyer_country);
  const comDados = vendas.filter(temDado);
  const vgvTotal = vendas.reduce((s, v) => s + (Number(v.sale_value) || 0), 0);
  const idades = comDados.map((v) => v.buyer_age).filter((n): n is number => typeof n === "number" && Number.isFinite(n));

  const bairros = new Map<string, { nome: string; cidade: string; vendas: number; vgv: number; somaM2: number; nM2: number }>();
  for (const v of comDados) {
    if (!v.neighborhood) continue;
    const k = chaveLugar(v.neighborhood);
    const b = bairros.get(k) ?? { nome: v.neighborhood, cidade: v.property_city ?? "", vendas: 0, vgv: 0, somaM2: 0, nM2: 0 };
    const valor = Number(v.sale_value) || 0;
    b.vendas += 1;
    b.vgv += valor;
    if (v.private_area_m2 && v.private_area_m2 > 0) { b.somaM2 += valor / v.private_area_m2; b.nM2 += 1; }
    bairros.set(k, b);
  }
  const totalBairros = Array.from(bairros.values()).reduce((s, b) => s + b.vendas, 0);

  return {
    totalVendas: vendas.length,
    comDados: comDados.length,
    vgvTotal: r2(vgvTotal),
    ticketMedio: vendas.length ? r2(vgvTotal / vendas.length) : null,
    idadeMedia: idades.length ? Math.round(idades.reduce((s, n) => s + n, 0) / idades.length) : null,
    porTipologia: contar(comDados, (v) => v.property_type, TIPOLOGIAS),
    porEstagio: contar(comDados, (v) => v.construction_stage, ESTAGIOS),
    porFinalidade: contar(comDados, (v) => v.purchase_purpose, FINALIDADES),
    porPagamento: contar(comDados, (v) => v.payment_method, PAGAMENTOS),
    porCanal: contar(comDados, (v) => v.lead_channel, CANAIS),
    porMotivo: contar(comDados, (v) => v.purchase_reason, MOTIVOS),
    origem: contar(comDados, (v) => origemDoComprador({ buyer_state: v.buyer_state ?? null, buyer_country: v.buyer_country ?? null, buyer_city: v.buyer_city ?? null }), ORIGENS),
    porUf: contar(comDados.filter((v) => origemDoComprador({ buyer_state: v.buyer_state ?? null, buyer_country: v.buyer_country ?? null, buyer_city: null }) !== "exterior"), (v) => v.buyer_state),
    porBairro: Array.from(bairros.entries()).map(([chave, b]) => ({
      chave, rotulo: b.nome, cidade: b.cidade, vendas: b.vendas, vgv: r2(b.vgv), pct: totalBairros ? r1((b.vendas / totalBairros) * 100) : 0,
      m2Medio: b.nM2 ? Math.round(b.somaM2 / b.nM2) : null,
    })).sort((a, b) => b.vendas - a.vendas || b.vgv - a.vgv),
  };
}

// ── Tráfego ──────────────────────────────────────────────────────────────────

export interface CampanhaTrafego { id: string; name: string; objective: string | null }
export interface AnuncioTrafego { id: string; campaign_id: string | null; formato: string | null }
export interface MetricaAnuncio { ad_id: string; spend: number | string; leads: number | null; conversas: number | null; resultados: number | null }
export interface MetricaCampanha { campaign_id: string; spend: number | string; leads: number | null; messaging_results: { total?: number } | null }

export type Publico = "exterior" | "brasil" | "misto" | "remarketing";

/** Lê o público pelo padrão de nome das campanhas da Genesy ([PORTUGAL | EUA | UK], [BR + EU], [REMARKETING]…). */
export function publicoDaCampanha(nome: string): Publico {
  const n = nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  if (/REMARKETING|\bRMKT\b|VIDEO VIEW/.test(n)) return "remarketing";
  const fora = /PORTUGAL|\bPT\b|\bPORT\b|\bEUA\b|\bUSA\b|\bUK\b|GRINGO|EXTERIOR|EUROPA|\bEU\b|INTERNACIONAL/.test(n);
  const br = /\bBR\b|BRASIL/.test(n);
  if (fora && br) return "misto";
  return fora ? "exterior" : "brasil";
}

const FORMATOS: Record<string, string> = { imagem: "Estático", video: "Vídeo e reels", carrossel: "Carrossel" };

export interface LinhaCusto { chave: string; rotulo: string; gasto: number; resultados: number; custo: number | null }

export interface ResumoTrafego {
  investimento: number;
  leads: number;
  conversas: number;
  custoPorLead: number | null;
  porFormato: LinhaCusto[];
  direct: LinhaCusto;
  porPublico: LinhaCusto[];
  campanhasConversa: LinhaCusto[];
  campanhasFormulario: LinhaCusto[];
}

const linhaCusto = (chave: string, rotulo: string, gasto: number, resultados: number): LinhaCusto => ({ chave, rotulo, gasto: r2(gasto), resultados, custo: resultados > 0 ? r2(gasto / resultados) : null });

const ehConversa = (objective: string | null | undefined) => objective === "engajamento" || objective === "mensagens";
/** Campanhas que geram lead (formulário, site). Alcance e tráfego ficam fora das comparações de custo. */
const ehFormulario = (objective: string | null | undefined) => !objective || objective === "leads" || objective === "conversoes" || objective === "vendas";

export function resumirTrafego(input: { campanhas: CampanhaTrafego[]; anuncios: AnuncioTrafego[]; metricasAnuncio: MetricaAnuncio[]; metricasCampanha: MetricaCampanha[] }): ResumoTrafego {
  const campanhas = new Map(input.campanhas.map((c) => [c.id, c]));
  const anuncios = new Map(input.anuncios.map((a) => [a.id, a]));

  // Totais e por campanha (nível campanha: cobre também contas sem sync por anúncio)
  const porCampanha = new Map<string, { gasto: number; leads: number; conversas: number }>();
  for (const m of input.metricasCampanha) {
    const c = porCampanha.get(m.campaign_id) ?? { gasto: 0, leads: 0, conversas: 0 };
    c.gasto += Number(m.spend) || 0;
    c.leads += m.leads ?? 0;
    c.conversas += m.messaging_results?.total ?? 0;
    porCampanha.set(m.campaign_id, c);
  }
  let investimento = 0, leads = 0, conversas = 0;
  for (const c of Array.from(porCampanha.values())) { investimento += c.gasto; leads += c.leads; conversas += c.conversas; }

  // Formato: só anúncios de campanhas de formulário, custo por lead
  const formato = new Map<string, { gasto: number; leads: number }>();
  for (const m of input.metricasAnuncio) {
    const ad = anuncios.get(m.ad_id);
    if (!ad?.formato) continue;
    const camp = ad.campaign_id ? campanhas.get(ad.campaign_id) : undefined;
    if (camp && !ehFormulario(camp.objective)) continue;
    const f = formato.get(ad.formato) ?? { gasto: 0, leads: 0 };
    f.gasto += Number(m.spend) || 0;
    f.leads += m.leads ?? 0;
    formato.set(ad.formato, f);
  }

  const publico = new Map<Publico, { gasto: number; leads: number }>();
  const conversa: LinhaCusto[] = [];
  const formulario: LinhaCusto[] = [];
  let gastoDirect = 0, totalConversas = 0;
  for (const [id, c] of Array.from(porCampanha.entries())) {
    const camp = campanhas.get(id);
    if (!camp || c.gasto <= 0) continue;
    if (ehConversa(camp.objective)) {
      gastoDirect += c.gasto;
      totalConversas += c.conversas;
      conversa.push(linhaCusto(id, camp.name, c.gasto, c.conversas));
      continue;
    }
    if (!ehFormulario(camp.objective)) continue;
    formulario.push(linhaCusto(id, camp.name, c.gasto, c.leads));
    const p = publicoDaCampanha(camp.name);
    const atual = publico.get(p) ?? { gasto: 0, leads: 0 };
    atual.gasto += c.gasto;
    atual.leads += c.leads;
    publico.set(p, atual);
  }

  const ordemCusto = (a: LinhaCusto, b: LinhaCusto) => (a.custo ?? Infinity) - (b.custo ?? Infinity);
  return {
    investimento: r2(investimento),
    leads,
    conversas,
    custoPorLead: leads + conversas > 0 ? r2(investimento / (leads + conversas)) : null,
    porFormato: Array.from(formato.entries()).map(([k, f]) => linhaCusto(k, FORMATOS[k] ?? k, f.gasto, f.leads)).sort(ordemCusto),
    direct: linhaCusto("direct", "Conversa no direct", gastoDirect, totalConversas),
    porPublico: (["exterior", "brasil"] as const).filter((p) => publico.has(p)).map((p) => linhaCusto(p, p === "exterior" ? "Público exterior" : "Público Brasil", publico.get(p)!.gasto, publico.get(p)!.leads)),
    campanhasConversa: conversa.filter((c) => c.resultados >= 5).sort(ordemCusto).slice(0, 6),
    campanhasFormulario: formulario.filter((c) => c.resultados >= 5).sort(ordemCusto).slice(0, 6),
  };
}

// ── Pacote da tela ───────────────────────────────────────────────────────────

export interface PacoteInteligencia {
  atualizadoEm: string;
  dias: number;
  avisos: string[];
  mercado: Mercado;
  vgv: ResumoVgv;
  trafego: ResumoTrafego & { leadsNoCrm: number | null };
  criativos: ResumoCriativos;
}

export interface Alerta { tom: "oportunidade" | "lideranca" | "trafego" | "comprador" | "atencao"; titulo: string; texto: string }

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: v < 100 ? 2 : 0 });
const pct = (v: number) => `${v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;

/** Frases do "ao vivo" no topo da tela, só com o que os dados sustentam. */
export function gerarAlertas(p: PacoteInteligencia): Alerta[] {
  const out: Alerta[] = [];
  const media = p.mercado.joaoPessoa.valorizacao?.valor ?? null;
  const mediaM2 = p.mercado.joaoPessoa.m2?.valor ?? null;
  const comPreco = p.mercado.bairros.filter((b) => b.valorizacao !== null && b.m2 !== null);
  const oportunidade = [...comPreco].filter((b) => mediaM2 === null || b.m2! <= mediaM2 * 1.1).sort((a, b) => b.valorizacao! - a.valorizacao!)[0];
  if (oportunidade && media !== null && oportunidade.valorizacao! > media) {
    out.push({ tom: "oportunidade", titulo: "Oportunidade", texto: `${oportunidade.nome} valoriza ${pct(oportunidade.valorizacao!)} em 12 meses com m² de ${brl(oportunidade.m2!)}${mediaM2 ? `, ${oportunidade.m2! < mediaM2 ? "abaixo" : "perto"} da média da cidade` : ""}.` });
  }
  const lider = [...p.mercado.bairros].filter((b) => b.unidades !== null && b.cidade === "João Pessoa").sort((a, b) => b.unidades! - a.unidades!)[0];
  const total = p.mercado.joaoPessoa.unidades?.valor;
  if (lider && total) out.push({ tom: "lideranca", titulo: "Liderança", texto: `${lider.nome} vendeu ${lider.unidades} unidades novas em ${lider.periodoVendas ?? "um mês"}: ${Math.round((lider.unidades! / total) * 100)}% da capital.` });
  const [melhor, segundo] = p.trafego.porFormato;
  if (melhor && segundo && melhor.custo !== null && segundo.custo !== null) out.push({ tom: "trafego", titulo: "Tráfego", texto: `${melhor.rotulo} trouxe lead de formulário a ${brl(melhor.custo)}; ${segundo.rotulo.toLowerCase()}, a ${brl(segundo.custo)} (${p.dias} dias).` });
  const fora = p.mercado.destaques.find((d) => d.metrica === "compradores_fora_pb_alto_padrao");
  if (fora) out.push({ tom: "comprador", titulo: "Comprador", texto: `${fora.valor.toLocaleString("pt-BR")}% das compras acima de R$ 3 mi foram feitas por quem não mora na Paraíba (${fora.periodo}).` });
  const exteriorVgv = p.vgv.origem.find((o) => o.chave === "exterior");
  if (exteriorVgv && exteriorVgv.vendas > 0) out.push({ tom: "comprador", titulo: "Nossos clientes", texto: `${exteriorVgv.pct.toLocaleString("pt-BR")}% das vendas registradas no VGV foram para compradores que moram fora do Brasil.` });
  if (p.trafego.leadsNoCrm === 0 && p.trafego.leads > 0) out.push({ tom: "atencao", titulo: "Atenção", texto: `Nenhum lead de anúncio chegou ao CRM nos últimos ${p.dias} dias: sem isso não há custo por venda.` });
  if (p.vgv.totalVendas > 0 && p.vgv.comDados === 0) out.push({ tom: "atencao", titulo: "VGV", texto: "As vendas registradas ainda não têm tipologia, bairro e comprador. Os campos novos do VGV preenchem o módulo com dados reais." });
  return out;
}
