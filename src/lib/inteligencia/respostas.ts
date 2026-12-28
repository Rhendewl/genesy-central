// ─────────────────────────────────────────────────────────────────────────────
// Inteligência Imobiliária — a resposta de cada pilar em linguagem direta.
// Usada no topo de cada aba, na faixa de abas e no resumo em PDF. Só afirma o
// que os dados sustentam; sem dado, diz o que falta.
// ─────────────────────────────────────────────────────────────────────────────

import type { PacoteInteligencia } from "./agregacao";
import { GANCHO_POR_ID, type ResumoObjetivo } from "./criativos";
import { PERFIS, PORQUE_TIPOLOGIA, ROTULO_PARTICIPACAO, type PerfilId } from "./perfis";

export type PilarId = "onde" | "oque" | "quem" | "como";

export interface RespostaPilar {
  pergunta: string;
  /** 2 a 4 palavras, para a faixa de abas. */
  curta: string;
  /** A resposta em uma frase. */
  frase: string;
  numeros: Array<{ valor: string; rotulo: string }>;
  acao: string;
  /** Evidências curtas, para o PDF. */
  pontos: string[];
}

const brl = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 }));
const pct = (v: number | null | undefined, sinal = false) => (v == null ? "—" : `${sinal && v > 0 ? "+" : ""}${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`);
/** Primeira letra minúscula, sem mexer em siglas como R$ e MCMV. */
const minuscula = (t: string) => (/^[A-ZÁÉÍÓÚ][a-záéíóúãõâêôç]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const lista = (itens: string[]) => (itens.length <= 1 ? itens.join("") : `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`);
const milhar = (v: number) => (v >= 1e6 ? `R$ ${(v / 1e6).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi` : `R$ ${Math.round(v / 1000).toLocaleString("pt-BR")} mil`);

function onde(d: PacoteInteligencia): RespostaPilar {
  const { mercado, vgv } = d;
  const total = mercado.joaoPessoa.unidades?.valor ?? null;
  // Só o mês mais recente com ranking de bairros: meses diferentes não se comparam.
  const doJp = mercado.bairros.filter((b) => b.unidades !== null && b.cidade === "João Pessoa");
  const mesRecente = doJp.map((b) => b.mesVendas ?? "").sort().pop();
  const vendem = doJp.filter((b) => b.mesVendas === mesRecente).sort((a, b) => b.unidades! - a.unidades!);
  const top = vendem.slice(0, 3);
  const somaTop = top.reduce((s, b) => s + b.unidades!, 0);
  const mediaM2 = mercado.joaoPessoa.m2?.valor ?? null;
  const mediaV = mercado.joaoPessoa.valorizacao?.valor ?? null;
  const oportunidade = mercado.bairros.filter((b) => b.valorizacao !== null && b.m2 !== null && (mediaM2 === null || b.m2 <= mediaM2 * 1.1))
    .sort((a, b) => b.valorizacao! - a.valorizacao!)[0];
  const maisCaro = mercado.bairros.filter((b) => b.m2 !== null).sort((a, b) => b.m2! - a.m2!)[0];
  const genesy = vgv.porBairro[0];
  const maisLancou = mercado.bairros.filter((b) => b.lancamentos !== null).sort((a, b) => b.lancamentos! - a.lancamentos!)[0];

  if (!top.length) {
    return {
      pergunta: "Onde está vendendo", curta: "Sem dado de bairro", frase: "Ainda não há vendas por bairro carregadas para João Pessoa.",
      numeros: [], acao: "Carregue o Índice Creci 360° do mês e preencha o bairro nas vendas do VGV.", pontos: [],
    };
  }
  const periodo = top[0].periodoVendas ?? "no último mês";
  const share = total ? Math.round((somaTop / total) * 100) : null;
  const frase = `${lista(top.map((b) => b.nome))} ${top.length > 1 ? "lideram" : "lidera"} as vendas de imóveis novos: ${somaTop} unidades em ${periodo}${share !== null ? `, ${share}% da capital` : ""}.`;
  const numeros = [
    { valor: String(top[0].unidades), rotulo: `unidades em ${top[0].nome}` },
    ...(share !== null ? [{ valor: `${share}%`, rotulo: `das vendas nos ${top.length} líderes` }] : []),
    ...(oportunidade ? [{ valor: pct(oportunidade.valorizacao, true), rotulo: `${oportunidade.nome} em 12 meses` }] : []),
  ].slice(0, 3);
  const pontos = [
    `${top[0].nome}: ${top[0].unidades} unidades novas vendidas em ${periodo}${total ? ` (${Math.round((top[0].unidades! / total) * 100)}% de João Pessoa)` : ""}.`,
    ...(oportunidade && mediaV !== null ? [`${oportunidade.nome} valorizou ${pct(oportunidade.valorizacao, true)} em 12 meses (média da cidade: ${pct(mediaV, true)}) com m² de ${brl(oportunidade.m2)}.`] : []),
    ...(maisCaro ? [`m² mais caro: ${maisCaro.nome}, ${brl(maisCaro.m2)} (média da cidade: ${brl(mediaM2)}).`] : []),
    ...(maisLancou ? [`Mais lançamentos: ${maisLancou.nome}, ${maisLancou.lancamentos} unidades em ${maisLancou.periodoLancamentos}.`] : []),
    ...(mercado.cabedelo.unidades ? [`Cabedelo: ${mercado.cabedelo.unidades.valor} unidades novas em ${mercado.cabedelo.unidades.periodo}; Intermares, Poço e Jacaré lideram.`] : []),
    ...(genesy ? [`Nos clientes Genesy, ${genesy.rotulo} soma mais vendas: ${genesy.vendas} (${pct(genesy.pct)}).`] : []),
  ];
  return {
    pergunta: "Onde está vendendo",
    curta: `${top[0].nome} lidera`,
    frase,
    numeros,
    acao: `Concentre a verba de lançamento na orla sul (${lista(top.map((b) => b.nome))}).${oportunidade ? ` Para quem busca valorização com m² menor, mostre ${oportunidade.nome}.` : ""}`,
    pontos,
  };
}

function oque(d: PacoteInteligencia): RespostaPilar {
  const { mercado, vgv } = d;
  const part = (metrica: string) => mercado.participacoes.filter((p) => p.metrica === metrica).sort((a, b) => b.valor - a.valor)[0];
  const tip = part("participacao_tipologia");
  const studio = mercado.participacoes.find((p) => p.metrica === "participacao_tipologia" && p.dimensao === "studio");
  const faixa = part("participacao_faixa_preco");
  const dorm = part("participacao_dormitorios");
  const est = part("participacao_estagio");
  const jp = mercado.joaoPessoa;
  const ticket = jp.unidades && jp.vgv ? (jp.vgv.valor * 1e6) / jp.unidades.valor : null;
  const rotulo = (p?: { metrica: string; dimensao: string }) => (p ? ROTULO_PARTICIPACAO[`${p.metrica}:${p.dimensao}`] ?? p.dimensao : "");
  const tipNome = tip ? (PORQUE_TIPOLOGIA[tip.dimensao]?.rotulo ?? tip.dimensao) : null;

  if (!tip && !faixa && !vgv.porTipologia.length) {
    return { pergunta: "O que está vendendo", curta: "Sem dado de produto", frase: "Ainda não há dados de tipologia e faixa de preço.", numeros: [], acao: "Preencha tipologia e metragem nas vendas do VGV.", pontos: [] };
  }
  const partes = [
    tipNome ? `${tipNome.toLowerCase()}${dorm ? ` de ${minuscula(rotulo(dorm))}` : ""}` : null,
    faixa ? `na ${minuscula(rotulo(faixa))}` : null,
    est?.dimensao === "em_obra" ? "ainda em obra" : null,
  ].filter(Boolean);
  const frase = `O que mais vende é ${partes.join(", ")}.${ticket ? ` O ticket médio dos novos é ${milhar(ticket)}.` : ""}`;
  const numeros = [
    ...(tip ? [{ valor: pct(tip.valor), rotulo: `${tipNome?.toLowerCase()}s nas vendas` }] : []),
    ...(faixa ? [{ valor: pct(faixa.valor), rotulo: minuscula(rotulo(faixa)) }] : []),
    ...(ticket ? [{ valor: milhar(ticket), rotulo: "ticket médio" }] : studio ? [{ valor: pct(studio.valor), rotulo: "studios" }] : []),
  ].slice(0, 3);
  const pontos = [
    ...(tip ? [`${tipNome}: ${pct(tip.valor)} das unidades novas vendidas (${tip.periodo}).${studio && tip.dimensao !== "studio" ? ` Studio: ${pct(studio.valor)}.` : ""}`] : []),
    ...(faixa ? [`${rotulo(faixa)}: ${pct(faixa.valor)} das vendas (${faixa.periodo}).`] : []),
    ...(dorm ? [`${rotulo(dorm)} lidera as vendas de moradia: ${pct(dorm.valor)} (${dorm.periodo}).`] : []),
    ...(est ? [`${rotulo(est)}: ${pct(est.valor)} das vendas (${est.periodo}).`] : []),
    ...(vgv.porTipologia[0] ? [`Nos clientes Genesy: ${vgv.porTipologia[0].rotulo} é a tipologia mais vendida (${pct(vgv.porTipologia[0].pct)}).`] : []),
  ];
  return {
    pergunta: "O que está vendendo",
    curta: [tipNome, faixa ? rotulo(faixa).replace("Faixa de ", "") : null].filter(Boolean).join(" · "),
    frase,
    numeros,
    acao: `Anuncie ${dorm ? minuscula(rotulo(dorm)) : "o produto líder"}${faixa ? ` com preço ou parcela visível na ${minuscula(rotulo(faixa))}` : ""}; ${studio ? "deixe o studio para as campanhas de investidor" : "separe produto de moradia e de investimento"}.`,
    pontos,
  };
}

/** Perfil que mais aparece nas vendas do VGV (com 5+ vendas com dado) ou null. */
export function perfilDominante(d: PacoteInteligencia): PerfilId | null {
  if (d.vgv.comDados < 5) return null;
  const pagamento = new Map(d.vgv.porPagamento.map((p) => [p.chave, p.pct]));
  const finalidade = new Map(d.vgv.porFinalidade.map((p) => [p.chave, p.pct]));
  const peso = (id: PerfilId) => {
    const p = PERFIS.find((x) => x.id === id)!;
    return p.finalidades.reduce((s, f) => s + (finalidade.get(f) ?? 0), 0) / 2 + p.pagamentos.reduce((s, f) => s + (pagamento.get(f) ?? 0), 0);
  };
  return [...PERFIS].sort((a, b) => peso(b.id) - peso(a.id))[0]?.id ?? null;
}

function quem(d: PacoteInteligencia): RespostaPilar {
  const { mercado, vgv, trafego } = d;
  const fora = mercado.destaques.find((x) => x.metrica === "compradores_fora_pb_alto_padrao");
  const mcmv = mercado.participacoes.find((p) => p.metrica === "participacao_programa" && p.dimensao === "mcmv");
  const exterior = trafego.porPublico.find((p) => p.chave === "exterior");
  const brasil = trafego.porPublico.find((p) => p.chave === "brasil");
  const origemFora = vgv.origem.filter((o) => o.chave !== "paraiba").reduce((s, o) => s + o.pct, 0);
  const dominante = perfilDominante(d);
  const perfil = dominante ? PERFIS.find((p) => p.id === dominante)! : null;

  const frase = perfil
    ? `Nas vendas dos clientes, o comprador que mais aparece é ${minuscula(perfil.nome)} (${minuscula(perfil.quem)}).`
    : `Dois compradores movem o mercado: o investidor de fora, no alto padrão e na orla, e quem compra o primeiro imóvel pelo Minha Casa, Minha Vida.`;
  const numeros = [
    ...(fora ? [{ valor: pct(fora.valor), rotulo: "das compras acima de R$ 3 mi são de quem não mora na PB" }] : []),
    ...(mcmv ? [{ valor: pct(mcmv.valor), rotulo: "das unidades da PB saíram pelo MCMV" }] : []),
    ...(vgv.origem.length ? [{ valor: pct(origemFora), rotulo: "dos compradores dos clientes vêm de fora da PB" }] : exterior?.custo != null ? [{ valor: brl(exterior.custo), rotulo: "por lead do público exterior" }] : []),
  ].slice(0, 3);
  const pontos = [
    ...(fora ? [`${pct(fora.valor)} das compras acima de R$ 3 milhões foram feitas por quem não mora na Paraíba (${fora.periodo}).`] : []),
    ...(mcmv ? [`O Minha Casa, Minha Vida respondeu por ${pct(mcmv.valor)} das unidades vendidas na Paraíba (${mcmv.periodo}).`] : []),
    ...(exterior?.custo != null && brasil?.custo != null ? [`Lead do público exterior custou ${brl(exterior.custo)}; do Brasil, ${brl(brasil.custo)} (${d.dias} dias).`] : []),
    ...(vgv.porFinalidade[0] ? [`Nos clientes Genesy, ${pct(vgv.porFinalidade[0].pct)} compraram para ${vgv.porFinalidade[0].rotulo.toLowerCase()}.`] : []),
    ...(vgv.idadeMedia ? [`Idade média dos compradores no VGV: ${vgv.idadeMedia} anos.`] : []),
  ];
  return {
    pergunta: "Quem está comprando",
    curta: perfil ? perfil.nome : "Investidor e 1º imóvel",
    frase,
    numeros,
    acao: perfil ? `Escreva para ${minuscula(perfil.nome)}: ${minuscula(perfil.passos.find((p) => p.k === "Gancho")?.v ?? "")}.` : "Separe as campanhas: fora da PB com studio e renda de temporada; local com entrada e parcela que cabem no bolso.",
    pontos,
  };
}

/** O gancho que mais vence (com dado suficiente, se houver). */
export function ganchoVencedor(r: ResumoObjetivo) {
  const validos = r.porGancho.filter((g) => g.id !== "outro" && g.custo !== null);
  return validos.find((g) => !g.poucosDados) ?? validos[0] ?? null;
}

function como(d: PacoteInteligencia): RespostaPilar {
  const { trafego, criativos, dias } = d;
  const form = criativos.formulario;
  const gancho = ganchoVencedor(form);
  const formato = trafego.porFormato[0];
  const vencedor = form.vencedores[0];
  const media = form.custoMedio ?? trafego.custoPorLead;

  const frase = gancho
    ? `${gancho.rotulo} é o gancho que traz lead mais barato: ${brl(gancho.custo)} por lead${media ? `, contra ${brl(media)} da média` : ""}${formato ? `. No formato, ${formato.rotulo.toLowerCase()} vence` : ""}.`
    : formato
      ? `${formato.rotulo} traz o lead de formulário mais barato: ${brl(formato.custo)} por lead nos últimos ${dias} dias.`
      : "Ainda não há anúncios com resultado suficiente para comparar ganchos e formatos.";
  const numeros = [
    ...(gancho ? [{ valor: brl(gancho.custo), rotulo: `por lead com ${gancho.rotulo.toLowerCase()}` }] : []),
    ...(formato ? [{ valor: brl(formato.custo), rotulo: `por lead em ${formato.rotulo.toLowerCase()}` }] : []),
    { valor: (trafego.leads + trafego.conversas).toLocaleString("pt-BR"), rotulo: `leads e conversas em ${dias} dias` },
  ].slice(0, 3);
  const pontos = [
    ...(form.porGancho.filter((g) => g.id !== "outro").slice(0, 3).map((g) => `${g.rotulo}: ${g.resultados} leads a ${brl(g.custo)} (${g.anuncios} anúncio${g.anuncios === 1 ? "" : "s"})${g.poucosDados ? ", poucos dados" : ""}.`)),
    ...(vencedor?.leitura?.frase_gancho ? [`Criativo campeão: "${vencedor.leitura.frase_gancho}" — ${vencedor.resultados} leads a ${brl(vencedor.custo)}.`] : []),
    ...(trafego.porFormato.length > 1 ? [`Por formato: ${trafego.porFormato.map((f) => `${f.rotulo.toLowerCase()} ${brl(f.custo)}`).join(" · ")}.`] : []),
    ...(trafego.direct.custo != null ? [`Conversa no direct: ${brl(trafego.direct.custo)} por conversa (${trafego.direct.resultados}).`] : []),
    ...(trafego.leadsNoCrm === 0 && trafego.leads > 0 ? ["Nenhum lead de anúncio chegou ao CRM no período: sem isso não há custo por venda."] : []),
  ];
  const cat = gancho ? GANCHO_POR_ID.get(gancho.id) : null;
  return {
    pergunta: "Como vender",
    curta: gancho ? gancho.rotulo : formato ? formato.rotulo : "Ler criativos",
    frase,
    numeros,
    acao: gancho
      ? `Escale os criativos de ${gancho.rotulo.toLowerCase()} e crie variações com a mesma tese: ${cat?.tese.charAt(0).toLowerCase()}${cat?.tese.slice(1)}`
      : criativos.pendentes > 0 ? "Leia os criativos para descobrir qual gancho traz o lead mais barato." : "Rode criativos com ganchos diferentes por pelo menos 7 dias para comparar.",
    pontos,
  };
}

export function respostasDosPilares(d: PacoteInteligencia): Record<PilarId, RespostaPilar> {
  return { onde: onde(d), oque: oque(d), quem: quem(d), como: como(d) };
}
