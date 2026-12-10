// ─────────────────────────────────────────────────────────────────────────────
// Inteligência Imobiliária — criativos: categorias de gancho, leitura da IA,
// ranking por desempenho e o prompt para criar copies novas.
//
// Funções puras (sem banco e sem IA); a leitura com o modelo fica em
// criativos-ia.ts e as rotas em /api/marketing/inteligencia/criativos.
// ─────────────────────────────────────────────────────────────────────────────

import { publicoDaCampanha, type Publico } from "./agregacao";

const r2 = (v: number) => Math.round(v * 100) / 100;

export type GanchoId = "preco_condicao" | "localizacao" | "investimento" | "escassez" | "estilo_vida" | "prova" | "produto" | "curiosidade" | "outro";

export interface CategoriaGancho { id: GanchoId; rotulo: string; exemplo: string; tese: string; cor: string }

/** As categorias que a IA usa para classificar o gancho de cada criativo. */
export const GANCHOS: CategoriaGancho[] = [
  { id: "preco_condicao", rotulo: "Preço e condição", exemplo: "Entrada facilitada, parcelas, \"a partir de\"", tese: "Tira a objeção mais comum (\"não cabe no bolso\") antes do clique e filtra quem pode comprar.", cor: "#27a3ff" },
  { id: "localizacao", rotulo: "Localização", exemplo: "Vista mar, a 200 m da praia, nome do bairro", tese: "Endereço é o atributo que não se copia: o comprador já sabe o que o bairro vale.", cor: "#27f2e6" },
  { id: "investimento", rotulo: "Investimento e renda", exemplo: "Valorização, renda de temporada, retorno", tese: "Transforma o imóvel em número: fala com quem compra com a calculadora na mão.", cor: "#a3e635" },
  { id: "escassez", rotulo: "Escassez e urgência", exemplo: "Últimas unidades, tabela nova, pré-lançamento", tese: "Dá um motivo para agir agora e não \"depois eu vejo\".", cor: "#fe7b4a" },
  { id: "estilo_vida", rotulo: "Estilo de vida", exemplo: "Rotina na praia, lazer, mudar para João Pessoa", tese: "Vende a vida depois da compra; funciona com quem compra para morar.", cor: "#f472b6" },
  { id: "prova", rotulo: "Prova e confiança", exemplo: "Construtora, entrega no prazo, unidades vendidas", tese: "Reduz o medo de quem compra na planta e de longe.", cor: "#eab308" },
  { id: "produto", rotulo: "Produto e diferenciais", exemplo: "Planta, metragem, rooftop, acabamento", tese: "Mostra o que o imóvel tem; ganha força quando o diferencial é raro na região.", cor: "#a78bfa" },
  { id: "curiosidade", rotulo: "Curiosidade e pergunta", exemplo: "\"Você sabia…\", pergunta direta, comparação", tese: "Abre uma lacuna que só se fecha lendo o anúncio inteiro.", cor: "#94a3b8" },
  { id: "outro", rotulo: "Outro", exemplo: "Não se encaixa nas categorias acima", tese: "", cor: "#6b7280" },
];
export const GANCHO_POR_ID = new Map(GANCHOS.map((g) => [g.id, g]));
const IDS_GANCHO = new Set<string>(GANCHOS.map((g) => g.id));

export const GATILHOS: Record<string, string> = {
  escassez: "Escassez", urgencia: "Urgência", prova_social: "Prova social", autoridade: "Autoridade", novidade: "Novidade",
  exclusividade: "Exclusividade", ganho: "Ganho financeiro", medo_perder: "Medo de perder", pertencimento: "Pertencimento",
  curiosidade: "Curiosidade", facilidade: "Facilidade", seguranca: "Segurança",
};

export interface OfertaCriativo { preco: string | null; entrada: string | null; parcelas: string | null; condicao: string | null }

export interface LeituraCriativo {
  texto_imagem: string | null;
  headline: string | null;
  gancho: GanchoId;
  gancho_secundario: GanchoId | null;
  frase_gancho: string | null;
  angulo: string | null;
  promessa: string | null;
  oferta: OfertaCriativo;
  gatilhos: string[];
  cta: string | null;
  publico: string | null;
  visual: string | null;
  tese: string | null;
  imagem_lida: boolean;
  /** "ia" quando um modelo leu; "local" quando foi o OCR com regras, sem IA. */
  metodo: MetodoLeitura;
  /** Leitura local feita por uma versão anterior das regras: é refeita sozinha. */
  desatualizada?: boolean;
}

export type MetodoLeitura = "ia" | "local";
/** Valor gravado em creative_readings.modelo pela leitura local. Mude a versão ao mudar as regras: as leituras antigas são refeitas. */
export const MODELO_LOCAL = "local-ocr-2";
export const ehModeloLocal = (modelo: string | null | undefined) => Boolean(modelo?.startsWith("local-ocr"));

const texto = (v: unknown, max = 600) => {
  if (typeof v !== "string") return null;
  const t = v.replace(/\s+/g, " ").trim();
  return t && !/^(null|n\/a|nenhum|nenhuma|-)$/i.test(t) ? t.slice(0, max) : null;
};
const gancho = (v: unknown): GanchoId | null => (typeof v === "string" && IDS_GANCHO.has(v) ? (v as GanchoId) : null);

/** Confere e limpa o JSON devolvido pelo modelo. */
export function normalizarLeitura(bruto: unknown, imagemLida: boolean, metodo: MetodoLeitura = "ia"): LeituraCriativo {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const of = (o.oferta && typeof o.oferta === "object" ? o.oferta : {}) as Record<string, unknown>;
  const principal = gancho(o.gancho) ?? "outro";
  const secundario = gancho(o.gancho_secundario);
  return {
    texto_imagem: texto(o.texto_imagem, 2000),
    headline: texto(o.headline, 200),
    gancho: principal,
    gancho_secundario: secundario && secundario !== principal ? secundario : null,
    frase_gancho: texto(o.frase_gancho, 240),
    angulo: texto(o.angulo, 240),
    promessa: texto(o.promessa, 240),
    oferta: { preco: texto(of.preco, 80), entrada: texto(of.entrada, 80), parcelas: texto(of.parcelas, 80), condicao: texto(of.condicao, 120) },
    gatilhos: Array.isArray(o.gatilhos) ? Array.from(new Set(o.gatilhos.filter((g): g is string => typeof g === "string" && g in GATILHOS))).slice(0, 5) : [],
    cta: texto(o.cta, 120),
    publico: texto(o.publico, 200),
    visual: texto(o.visual, 300),
    tese: texto(o.tese, 500),
    imagem_lida: imagemLida,
    metodo,
  };
}

// ── Desempenho ───────────────────────────────────────────────────────────────

export interface AnuncioCriativo {
  id: string;
  name: string;
  campaign_id: string | null;
  platform_account_id: string;
  formato: string | null;
  thumbnail_url: string | null;
  permalink: string | null;
  copy_texto?: string | null;
  copy_titulo?: string | null;
  copy_descricao?: string | null;
  cta_tipo?: string | null;
}

export interface MetricaCriativo { ad_id: string; spend: number | string; impressions: number | null; link_clicks: number | null; leads: number | null; conversas: number | null }
export interface CampanhaCriativo { id: string; name: string; objective: string | null }

export type ObjetivoCriativo = "formulario" | "conversa";

export interface CriativoResumo {
  id: string;
  nome: string;
  conta: string | null;
  campanha: string | null;
  publico: Publico;
  formato: string | null;
  thumbnail: string | null;
  permalink: string | null;
  objetivo: ObjetivoCriativo;
  gasto: number;
  impressoes: number;
  cliques: number;
  resultados: number;
  custo: number | null;
  ctr: number | null;
  copy: { texto: string | null; titulo: string | null; descricao: string | null; cta: string | null };
  leitura: LeituraCriativo | null;
}

export interface GanchoResumo { id: GanchoId; rotulo: string; cor: string; anuncios: number; gasto: number; resultados: number; custo: number | null; poucosDados: boolean; exemplo: string | null }

export interface ResumoObjetivo {
  objetivo: ObjetivoCriativo;
  custoMedio: number | null;
  porGancho: GanchoResumo[];
  vencedores: CriativoResumo[];
  piores: CriativoResumo[];
  gatilhos: Array<{ id: string; rotulo: string; vencedores: number; total: number }>;
}

export interface ResumoCriativos {
  dias: number;
  iaDisponivel: boolean;
  /** Anúncios com gasto no período. */
  total: number;
  lidos: number;
  pendentes: number;
  /** Quantos foram lidos sem IA (OCR + regras). */
  lidosLocal: number;
  formulario: ResumoObjetivo;
  conversa: ResumoObjetivo;
}

const ehConversa = (o: string | null | undefined) => o === "engajamento" || o === "mensagens";
const ehFormulario = (o: string | null | undefined) => !o || o === "leads" || o === "conversoes" || o === "vendas";

/** Mínimo de resultados para um anúncio entrar como vencedor. */
export const MIN_RESULTADOS_VENCEDOR = 5;
/** Mínimo de resultados para uma categoria de gancho deixar de ser "poucos dados". */
export const MIN_RESULTADOS_GANCHO = 30;

/** Junta anúncios, métricas do período e leituras em criativos com custo. Só entram anúncios com gasto. */
export function montarCriativos(input: {
  anuncios: AnuncioCriativo[];
  metricas: MetricaCriativo[];
  campanhas: CampanhaCriativo[];
  contas?: Array<{ id: string; account_name: string }>;
  leituras: Map<string, LeituraCriativo>;
}): CriativoResumo[] {
  const campanhas = new Map(input.campanhas.map((c) => [c.id, c]));
  const contas = new Map((input.contas ?? []).map((c) => [c.id, c.account_name]));
  const soma = new Map<string, { gasto: number; imp: number; cliques: number; leads: number; conversas: number }>();
  for (const m of input.metricas) {
    const s = soma.get(m.ad_id) ?? { gasto: 0, imp: 0, cliques: 0, leads: 0, conversas: 0 };
    s.gasto += Number(m.spend) || 0;
    s.imp += m.impressions ?? 0;
    s.cliques += m.link_clicks ?? 0;
    s.leads += m.leads ?? 0;
    s.conversas += m.conversas ?? 0;
    soma.set(m.ad_id, s);
  }
  const out: CriativoResumo[] = [];
  for (const ad of input.anuncios) {
    const s = soma.get(ad.id);
    if (!s || s.gasto <= 0) continue;
    const camp = ad.campaign_id ? campanhas.get(ad.campaign_id) : undefined;
    if (camp && !ehConversa(camp.objective) && !ehFormulario(camp.objective)) continue;
    const objetivo: ObjetivoCriativo = ehConversa(camp?.objective) ? "conversa" : "formulario";
    const resultados = objetivo === "conversa" ? s.conversas : s.leads;
    out.push({
      id: ad.id,
      nome: ad.name,
      conta: contas.get(ad.platform_account_id) ?? null,
      campanha: camp?.name ?? null,
      publico: publicoDaCampanha(camp?.name ?? ""),
      formato: ad.formato,
      thumbnail: ad.thumbnail_url,
      permalink: ad.permalink,
      objetivo,
      gasto: r2(s.gasto),
      impressoes: s.imp,
      cliques: s.cliques,
      resultados,
      custo: resultados > 0 ? r2(s.gasto / resultados) : null,
      ctr: s.imp > 0 ? r2((s.cliques / s.imp) * 100) : null,
      copy: { texto: ad.copy_texto ?? null, titulo: ad.copy_titulo ?? null, descricao: ad.copy_descricao ?? null, cta: ad.cta_tipo ?? null },
      leitura: input.leituras.get(ad.id) ?? null,
    });
  }
  return out;
}

/**
 * Quais anúncios ler primeiro: os que mais trazem resultado e depois os que mais
 * gastam. Com `melhorar`, os já lidos sem IA entram depois dos não lidos, para a
 * IA refazer a leitura quando estiver disponível.
 */
export function escolherParaLer(criativos: CriativoResumo[], limite: number, melhorar = false): CriativoResumo[] {
  const ordem = (a: CriativoResumo, b: CriativoResumo) => b.resultados - a.resultados || b.gasto - a.gasto;
  const naoLidos = criativos.filter((c) => !c.leitura).sort(ordem);
  const desatualizadas = criativos.filter((c) => c.leitura?.desatualizada).sort(ordem);
  const locais = melhorar ? criativos.filter((c) => c.leitura?.metodo === "local" && !c.leitura.desatualizada).sort(ordem) : [];
  return [...naoLidos, ...desatualizadas, ...locais].slice(0, limite);
}

function resumirObjetivo(lista: CriativoResumo[], objetivo: ObjetivoCriativo): ResumoObjetivo {
  const doObjetivo = lista.filter((c) => c.objetivo === objetivo);
  const gasto = doObjetivo.reduce((s, c) => s + c.gasto, 0);
  const resultados = doObjetivo.reduce((s, c) => s + c.resultados, 0);
  const custoMedio = resultados > 0 ? r2(gasto / resultados) : null;

  const lidos = doObjetivo.filter((c) => c.leitura);
  const grupos = new Map<GanchoId, { anuncios: number; gasto: number; resultados: number; melhor: CriativoResumo | null }>();
  for (const c of lidos) {
    const id = c.leitura!.gancho;
    const g = grupos.get(id) ?? { anuncios: 0, gasto: 0, resultados: 0, melhor: null };
    g.anuncios += 1;
    g.gasto += c.gasto;
    g.resultados += c.resultados;
    if (c.resultados >= MIN_RESULTADOS_VENCEDOR && (!g.melhor || (c.custo ?? Infinity) < (g.melhor.custo ?? Infinity))) g.melhor = c;
    grupos.set(id, g);
  }
  const porGancho: GanchoResumo[] = Array.from(grupos.entries()).map(([id, g]) => {
    const cat = GANCHO_POR_ID.get(id)!;
    return {
      id, rotulo: cat.rotulo, cor: cat.cor, anuncios: g.anuncios, gasto: r2(g.gasto), resultados: g.resultados,
      custo: g.resultados > 0 ? r2(g.gasto / g.resultados) : null,
      poucosDados: g.resultados < MIN_RESULTADOS_GANCHO,
      exemplo: g.melhor?.leitura?.frase_gancho ?? g.melhor?.leitura?.headline ?? null,
    };
  }).sort((a, b) => Number(a.poucosDados) - Number(b.poucosDados) || (a.custo ?? Infinity) - (b.custo ?? Infinity));

  const elegiveis = doObjetivo.filter((c) => c.resultados >= MIN_RESULTADOS_VENCEDOR && c.custo !== null);
  const vencedores = [...elegiveis].sort((a, b) => a.custo! - b.custo! || b.resultados - a.resultados).slice(0, 8);
  const idsVencedores = new Set(vencedores.map((c) => c.id));
  // Piores: gastaram pelo menos 2 resultados médios e custaram 50% acima da média (ou não trouxeram nada).
  const piores = custoMedio === null ? [] : doObjetivo
    .filter((c) => !idsVencedores.has(c.id) && c.gasto >= custoMedio * 2 && (c.custo === null || c.custo > custoMedio * 1.5))
    .sort((a, b) => b.gasto - a.gasto).slice(0, 4);

  const contagem = new Map<string, { vencedores: number; total: number }>();
  for (const c of lidos) {
    for (const g of c.leitura!.gatilhos) {
      const x = contagem.get(g) ?? { vencedores: 0, total: 0 };
      x.total += 1;
      if (idsVencedores.has(c.id)) x.vencedores += 1;
      contagem.set(g, x);
    }
  }
  const gatilhos = Array.from(contagem.entries()).map(([id, x]) => ({ id, rotulo: GATILHOS[id] ?? id, ...x }))
    .sort((a, b) => b.vencedores - a.vencedores || b.total - a.total);

  return { objetivo, custoMedio, porGancho, vencedores, piores, gatilhos };
}

export function resumirCriativos(criativos: CriativoResumo[], opts: { dias: number; iaDisponivel: boolean }): ResumoCriativos {
  const lidos = criativos.filter((c) => c.leitura).length;
  return {
    dias: opts.dias,
    iaDisponivel: opts.iaDisponivel,
    total: criativos.length,
    lidos,
    pendentes: criativos.length - lidos + criativos.filter((c) => c.leitura?.desatualizada).length,
    lidosLocal: criativos.filter((c) => c.leitura?.metodo === "local").length,
    formulario: resumirObjetivo(criativos, "formulario"),
    conversa: resumirObjetivo(criativos, "conversa"),
  };
}

// ── Prompt para criar copies novas ───────────────────────────────────────────

const brl = (v: number | null) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: v < 100 ? 2 : 0 }));
const FORMATO: Record<string, string> = { imagem: "estático", video: "vídeo/reels", carrossel: "carrossel" };
const PUBLICO: Record<Publico, string> = { exterior: "exterior (Portugal, EUA, Reino Unido)", brasil: "Brasil", misto: "Brasil + exterior", remarketing: "remarketing" };

function fichaCriativo(c: CriativoResumo, i: number, unidade: string) {
  const l = c.leitura;
  const linhas = [
    `### Criativo ${i + 1}${l ? ` — ${GANCHO_POR_ID.get(l.gancho)?.rotulo}${l.gancho_secundario ? ` + ${GANCHO_POR_ID.get(l.gancho_secundario)?.rotulo}` : ""}` : ""}`,
    `- Resultado: ${c.resultados} ${unidade} a ${brl(c.custo)} cada (${brl(c.gasto)} investidos${c.ctr != null ? `, CTR ${c.ctr.toLocaleString("pt-BR")}%` : ""})`,
    `- Formato: ${FORMATO[c.formato ?? ""] ?? c.formato ?? "—"} · Público: ${PUBLICO[c.publico]}${c.conta ? ` · Conta: ${c.conta}` : ""}`,
  ];
  if (l?.frase_gancho) linhas.push(`- Frase que prende: "${l.frase_gancho}"`);
  if (l?.headline && l.headline !== l.frase_gancho) linhas.push(`- Headline: "${l.headline}"`);
  if (l?.texto_imagem) linhas.push(`- Texto na arte, na ordem de leitura${l.metodo === "local" ? " (lido por OCR, pode ter pequenos erros de letra)" : ""}: "${l.texto_imagem}"`);
  if (c.copy.titulo) linhas.push(`- Título do anúncio: "${c.copy.titulo}"`);
  if (c.copy.texto) linhas.push(`- Texto principal do anúncio: "${c.copy.texto.replace(/\s+/g, " ").slice(0, 700)}"`);
  const of = l?.oferta;
  const oferta = of ? [of.preco && `preço ${of.preco}`, of.entrada && `entrada ${of.entrada}`, of.parcelas && `parcelas ${of.parcelas}`, of.condicao].filter(Boolean).join(", ") : "";
  if (oferta) linhas.push(`- Oferta: ${oferta}`);
  if (l?.angulo) linhas.push(`- Ângulo: ${l.angulo}`);
  if (l?.promessa) linhas.push(`- Promessa: ${l.promessa}`);
  if (l?.gatilhos.length) linhas.push(`- Gatilhos: ${l.gatilhos.map((g) => GATILHOS[g] ?? g).join(", ")}`);
  if (l?.cta || c.copy.cta) linhas.push(`- Chamada para ação: ${l?.cta ?? c.copy.cta}`);
  if (l?.visual) linhas.push(`- Visual: ${l.visual}`);
  if (l?.tese && l.metodo !== "local") linhas.push(`- Leitura da plataforma sobre por que funcionou: ${l.tese}`);
  if (!l) linhas.push(`- Nome do anúncio: ${c.nome}${c.campanha ? ` · Campanha: ${c.campanha}` : ""}`);
  if (!l && !c.copy.texto && !c.copy.titulo) linhas.push("- Texto e arte ainda não disponíveis: use só como referência de resultado.");
  return linhas.join("\n");
}

/**
 * Prompt completo para colar numa IA: os criativos vencedores destrinchados, o
 * contraste com os que não funcionaram e o método para pensar e escrever copies
 * novas na mesma lógica.
 */
export function montarPromptGanchos(resumo: ResumoObjetivo, ctx: { dias: number; empreendimento?: string; quantidade?: number }): string {
  const unidade = resumo.objetivo === "conversa" ? "conversas no direct" : "leads de formulário";
  const quantidade = ctx.quantidade ?? 10;
  const ranking = resumo.porGancho.filter((g) => g.id !== "outro");
  const partes: string[] = [];

  partes.push(`# Papel
Você é um redator sênior de anúncios imobiliários para Meta Ads (Instagram e Facebook), especialista em lançamentos e imóveis na planta em João Pessoa e Cabedelo (PB). Trabalha para a Genesy, agência de marketing imobiliário. Seu trabalho aqui tem duas partes: primeiro entender a fundo POR QUE os criativos abaixo venceram; depois usar essa tese para escrever copies novas que tenham a mesma lógica, sem copiar as frases.`);

  partes.push(`# Contexto do mercado
- João Pessoa é uma das capitais que mais valorizam no país; a orla (Cabo Branco, Manaíra, Bessa, Altiplano, Jardim Oceania) concentra lançamentos e o comprador de fora.
- Quatro compradores dominam: o investidor de fora (Sudeste, estados vizinhos e exterior, compra studio/1 quarto para renda de temporada), o alto padrão (3 a 4 suítes, vista mar, paga à vista ou com entrada alta), a família local (2 a 3 quartos, financiamento, perto de escola e trabalho) e o primeiro imóvel (Minha Casa, Minha Vida, entrada baixa, bairros em expansão).
- O lead de anúncio decide em segundos, rolando o feed. Ninguém lê o anúncio inteiro se a primeira frase não prender.`);

  partes.push(`# Os dados
Período: últimos ${ctx.dias} dias, contas de anúncio da Genesy. Métrica de sucesso: custo por ${resumo.objetivo === "conversa" ? "conversa iniciada no direct" : "lead de formulário"}${resumo.custoMedio != null ? ` (média do período: ${brl(resumo.custoMedio)})` : ""}. Lead não é venda: aqui medimos a capacidade do criativo de gerar interesse qualificado a um custo baixo.${ctx.empreendimento ? `\nEmpreendimento para o qual as copies novas serão escritas: ${ctx.empreendimento}.` : ""}`);

  if (ranking.length) {
    partes.push(`## Desempenho por tipo de gancho
${ranking.map((g) => `- ${g.rotulo}: ${g.anuncios} anúncio(s), ${g.resultados} ${unidade}, ${brl(g.custo)} cada${g.poucosDados ? " (poucos dados, trate como pista)" : ""}`).join("\n")}`);
  }

  const semLeitura = [...resumo.vencedores, ...resumo.piores].filter((c) => !c.leitura).length;
  if (semLeitura) {
    partes.push(`> Observação: ${semLeitura} criativo(s) abaixo ainda não têm o texto da arte lido pela plataforma. Quando houver a copy do anúncio, deduza você mesmo o gancho dela; quando não houver nenhum texto, não invente o conteúdo: baseie a tese nos criativos completos.`);
  }

  partes.push(`## Criativos vencedores (do mais barato para o mais caro)
${resumo.vencedores.length ? resumo.vencedores.map((c, i) => fichaCriativo(c, i, unidade)).join("\n\n") : "Ainda não há criativos com resultado suficiente no período."}`);

  if (resumo.piores.length) {
    partes.push(`## Criativos que gastaram e não entregaram (para contraste)
${resumo.piores.map((c, i) => fichaCriativo(c, i, unidade)).join("\n\n")}`);
  }

  if (resumo.gatilhos.length) {
    partes.push(`## Gatilhos mais presentes nos vencedores
${resumo.gatilhos.slice(0, 6).map((g) => `- ${g.rotulo}: em ${g.vencedores} vencedor(es), ${g.total} criativo(s) no total`).join("\n")}`);
  }

  partes.push(`# Parte 1 — Destrinche a tese dos vencedores
Antes de escrever qualquer copy, analise os vencedores um por um e depois em conjunto. Para cada vencedor, responda:
1. **Desejo**: qual desejo ou medo do comprador a primeira frase toca? (ganhar dinheiro, morar perto do mar, sair do aluguel, não perder a chance, segurança da família…)
2. **Tensão**: que pergunta a frase abre na cabeça de quem lê e que só o resto do anúncio responde?
3. **Especificidade**: quais números, nomes de bairro, metragens ou distâncias deixam a promessa concreta? Frase genérica ("seu sonho realizado") quase nunca vence.
4. **Mecanismo**: por que ESTE comprador, neste público e neste formato, parou de rolar? Ligue o gancho ao público (exterior, Brasil, remarketing).
5. **Fricção removida**: qual objeção a copy derruba antes do clique (preço, distância, confiança na construtora, prazo)?
6. **Estrutura**: como a informação está ordenada (gancho → prova → oferta → chamada)? Quantas palavras tem a arte?

Depois compare com os criativos que não entregaram: o que eles fazem diferente? (gancho vago, promessa sem número, informação demais na arte, público errado para o gancho, chamada fraca.)

Feche esta parte com **a tese vencedora** em no máximo 5 frases: "Neste mercado, para este comprador, o anúncio que prende é o que…". Liste também **3 padrões a repetir** e **3 erros a evitar**, sempre apontando o criativo que comprova cada um.`);

  partes.push(`# Parte 2 — Aprenda a pensar como os vencedores
Transforme a tese num método curto que você mesmo vai seguir:
- Comece pelo comprador e pelo desejo, não pelo imóvel.
- A primeira frase carrega o gancho inteiro e funciona sozinha, mesmo se ninguém ler o resto.
- Troque adjetivos por fatos: número, bairro, distância, metragem, prazo, condição.
- Um criativo, uma ideia. Se a arte precisa de duas ideias, são dois criativos.
- O preço ou a condição aparecem quando reduzem a objeção, não como enfeite.
- A chamada diz exatamente o que acontece depois do clique.`);

  partes.push(`# Parte 3 — Escreva ${quantidade} copies novas
Use a tese e o método. Distribua assim: metade explora o gancho que mais venceu, com ângulos diferentes; a outra metade testa variações dos outros ganchos que funcionaram, para aprendermos mais. Não repita frases dos criativos acima.

Para cada copy entregue, nesta ordem:
- **Gancho testado** (categoria) e **comprador** que ela mira
- **Cápsula** (selo curto no topo da arte, até 4 palavras. Ex.: PRÉ-LANÇAMENTO, ÚLTIMAS UNIDADES)
- **Headline da arte** (até 8 palavras; é a frase que prende)
- **Subheadline** (até 14 palavras; dá o fato que sustenta a headline)
- **Preço ou condição** (só se houver dado real; senão escreva [preencher com o dado do empreendimento])
- **CTA da arte** (até 4 palavras)
- **Texto principal do anúncio** (até 300 caracteres, primeira linha repete a força do gancho, sem emojis em excesso)
- **Por que deve funcionar**: uma frase ligando a copy à tese vencedora e ao criativo que a inspirou

# Regras
- Nunca invente preço, metragem, prazo de entrega, distância, rentabilidade ou número de unidades. Onde faltar dado, deixe um marcador entre colchetes.
- Não prometa retorno financeiro garantido.
- Português do Brasil, direto, sem clichês ("realize seu sonho", "o melhor da cidade", "imperdível").
- Arte de anúncio tem pouca leitura: headline + subheadline + preço + CTA cabem em 25 palavras.
- Para público exterior, deixe claro que dá para comprar à distância e em reais.`);

  return partes.join("\n\n");
}
