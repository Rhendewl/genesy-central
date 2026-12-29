/**
 * Apresentação institucional da Genesy, com foco em inteligência imobiliária
 * (pedido do usuário em 29/12/2026: mostrar que a Genesy vai além do tráfego
 * pago). Sequência: capa, o iceberg (o anúncio é a parte que aparece), quem
 * somos, clientes, as quatro perguntas da Inteligência Imobiliária (onde vende,
 * o que vende, quem compra, como vender), casos, ciclo de dados, Sistema
 * Genesy, plataforma, depoimentos e próximo passo. Sem diagnóstico, preço ou
 * compromisso. 15 slides.
 *
 * Ilustrações desenhadas em código (SVG e CSS), no estilo de vidro da
 * plataforma — G de vidro em camadas (símbolo de public/g-cinza.svg), colunas
 * de vidro, linha do tempo, linhas que se unem, ciclo de dados, órbita dos
 * pilares e painel do CRM. As únicas imagens são as logos dos clientes e os
 * prints dos depoimentos (public/brand/institucional/), a pedido do usuário.
 *
 * Fatos (informados pelo usuário em 09/12/2026 e do site): marketing desde
 * 2017, só mercado imobiliário desde 2024, +R$ 150 milhões em VGV, +R$ 1 milhão
 * em anúncios. Casos: briefing de posicionamento (sem nome de cliente).
 * Mercado: os mesmos dados públicos do módulo Inteligência Imobiliária
 * (FipeZAP nov/2026, Índice Creci 360° set e out/2026, IVV Paraíba), com a
 * fonte em cada slide; o mapa é o do módulo (src/lib/inteligencia/mapa-jp.ts).
 * Os perfis de comprador e o passo a passo de abordagem vêm de
 * src/lib/inteligencia/perfis.ts. Todos os textos são editáveis no modo edição.
 */
import { BAIRROS_JP, CABEDELO_PATH } from "@/lib/inteligencia/mapa-jp";
import { PERFIS } from "@/lib/inteligencia/perfis";
import { E, LOGO, svg, type SlideDef } from "./slides";

const IMG = "/brand/institucional";

const A = {
  pino: svg('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0119 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  predio: svg('<path d="M4 21V7l8-4 8 4v14M9 21v-4h6v4M8 10h1M12 10h1M16 10h-.01M8 14h1M12 14h1M16 14h-.01"/>'),
  pessoas: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0111 0M16 5.2a3 3 0 010 5.6M17.5 14.2a5.5 5.5 0 013 5.3"/>'),
  megafone: svg('<path d="M3 10v4h3l7 4V6L6 10H3zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>'),
  painel: svg('<rect x="3" y="4" width="18" height="14" rx="2.5"/><path d="M7 14v-3M11 14V9M15 14v-5M8 21h8"/>'),
  sino: svg('<path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 004 0"/>'),
  olho: svg('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
};

/** Símbolo G da Genesy (public/g-cinza.svg). */
const G_PATH =
  "M253.02,226.65h243.82c6.92,0,13.55-2.75,18.45-7.64l173.93-173.93c16.64-16.64,4.85-45.08-18.67-45.08H208.5c-6.29,0-12.31,2.5-16.76,6.94L8.24,190.45c-5.27,5.27-8.24,12.43-8.24,19.88v312.98c0,7.87,3.13,15.42,8.69,20.99l182.64,182.64c4.71,4.71,11.09,7.35,17.75,7.35h272.13c14.59,0,26.42-11.83,26.42-26.42v-200.23h139.69c14.59,0,26.42-11.83,26.42-26.42v-113.29c0-14.58-11.82-26.4-26.4-26.4h-113.6c-14.42,0-26.11,11.69-26.11,26.11v140h-254.77c-14.48,0-26.22-11.74-26.22-26.22v-228.4c0-14.56,11.8-26.36,26.36-26.36Z";
const G_VB = "0 0 697 734.29";

/**
 * G de vidro desenhado em camadas: as camadas de trás dão a espessura quando a
 * peça gira; a da frente tem o vidro, a borda acesa e o reflexo que percorre.
 */
function gVidro(id: string, cls = "") {
  const camadas = Array.from(
    { length: 7 },
    (_, k) => `<svg class="in-gl" style="--z:${k}" viewBox="${G_VB}" aria-hidden="true"><path d="${G_PATH}"/></svg>`,
  ).join("");
  return `<div class="in-gx ${cls}"><div class="in-gx3">${camadas}
    <svg class="in-gf" viewBox="${G_VB}" aria-hidden="true">
      <defs>
        <linearGradient id="${id}-f" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".26"/><stop offset=".45" stop-color="#cfe0ea" stop-opacity=".06"/><stop offset="1" stop-color="#fff" stop-opacity=".16"/></linearGradient>
        <linearGradient id="${id}-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#cfe0ea" stop-opacity=".7"/></linearGradient>
        <linearGradient id="${id}-s" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <clipPath id="${id}-c"><path d="${G_PATH}"/></clipPath>
      </defs>
      <path d="${G_PATH}" fill="url(#${id}-f)" stroke="url(#${id}-b)" stroke-width="4"/>
      <g clip-path="url(#${id}-c)"><rect class="in-gs" x="-520" y="-200" width="240" height="1200" fill="url(#${id}-s)"/></g>
    </svg></div></div>`;
}


const PILARES: [string, string][] = [
  ["Inteligência de mercado", "Bairro, produto e comprador estudados antes da primeira campanha."],
  ["Oferta e captação", "Oferta, público, criativos e páginas feitos para quem compra aquele imóvel."],
  ["Alinhamento comercial", "Script, cadência e análise semanal do atendimento com os corretores."],
  ["Dados de volta", "Cada visita e venda volta para a campanha e orienta a próxima decisão."],
];

/** Valorização em 12 meses por bairro (FipeZAP, nov/2026), a mesma carga do módulo. */
const VALORIZACAO: Record<string, number> = {
  aeroclube: 15.4, "jardim-cidade-universitaria": 14.4, "altiplano-cabo-branco": 13.1, "jardim-oceania": 10.4, manaira: 9.9,
  brisamar: 9.3, bessa: 9.2, "portal-do-sol": 6, torre: 5.5, "cabo-branco": 4.3,
};

/** Cor do bairro no mapa: do aço (menor valorização) ao verde da marca (maior). */
function corValorizacao(v: number) {
  const t = Math.max(0, Math.min(1, (v - 4) / (15.5 - 4)));
  const de = [58, 82, 98];
  const ate = [159, 240, 197];
  const c = de.map((x, i) => Math.round(x + (ate[i] - x) * t));
  return `rgb(${c.join(",")})`;
}

/** Recorte do mapa: a faixa leste de João Pessoa até o sul de Cabedelo. */
const MAPA_VB = { x: 262, y: 238, w: 356, h: 430 };

/** Mapa do módulo Inteligência Imobiliária: bairros coloridos pela valorização e três destaques. */
function mapaMercado() {
  const bairros = BAIRROS_JP.map((b) => {
    const v = VALORIZACAO[b.id];
    return v === undefined
      ? `<path class="in-mb" d="${b.d}"/>`
      : `<path class="in-mb on" style="--c:${corValorizacao(v)}" d="${b.d}"/>`;
  }).join("");
  const pino = (id: string, k: number, dx: number, dy: number, valor: string, rotulo: string) => {
    const b = BAIRROS_JP.find((x) => x.id === id);
    if (!b) return "";
    const lado = dx >= 0 ? "start" : "end";
    return `<g class="in-mp" style="--k:${k}">
      <line x1="${b.lx}" y1="${b.ly}" x2="${b.lx + dx}" y2="${b.ly + dy}"/>
      <circle class="pu" cx="${b.lx}" cy="${b.ly}" r="4"/><circle class="pt" cx="${b.lx}" cy="${b.ly}" r="2.6"/>
      <text x="${b.lx + dx + (dx >= 0 ? 4 : -4)}" y="${b.ly + dy - 2}" text-anchor="${lado}" class="v">${valor}</text>
      <text x="${b.lx + dx + (dx >= 0 ? 4 : -4)}" y="${b.ly + dy + 9}" text-anchor="${lado}" class="r">${rotulo}</text>
    </g>`;
  };
  return `<div class="in-mapa">
    <svg viewBox="${MAPA_VB.x} ${MAPA_VB.y} ${MAPA_VB.w} ${MAPA_VB.h}" aria-hidden="true">
      <path class="in-mcab" d="${CABEDELO_PATH}"/>
      ${bairros}
      ${pino("aeroclube", 0, 78, -38, "+15,4%", "Aeroclube · valorização em 12 meses")}
      ${pino("altiplano-cabo-branco", 1, 104, 22, "66 vendas", "Altiplano · out/2026")}
      ${pino("cabo-branco", 2, 48, -40, "R$ 12.424/m²", "Cabo Branco · o m² mais caro")}
    </svg>
    <div class="in-mleg"><span>Valorização em 12 meses</span><i></i><small>4%</small><small>15%</small></div>
  </div>`;
}

/** Barra de participação: rótulo, percentual e barra de vidro que cresce. */
const barra = (rotulo: string, pct: number, k: number, forte = false) =>
  `<div class="in-bar${forte ? " on" : ""}" style="--w:${pct}%;--k:${k}"><span>${rotulo}</span><b>${pct.toLocaleString("pt-BR")}%</b><i><em></em></i></div>`;

/** Dado com fonte: número que conta ao entrar, texto curto e a origem. */
const dado = (k: string, v: string, t: string, f: string, d: number) =>
  `<div class="in-dado" data-a data-r style="--d:${d}">${E(`${k}.v`, v, "in-num sv")}${E(`${k}.t`, t)}${E(`${k}.f`, f, "in-fonte")}</div>`;

export const SLIDES_INSTITUCIONAL: SlideDef[] = [
  {
    id: "in-capa",
    nome: "Capa",
    html: `<div class="floor"></div><div class="in-aura"><i></i><i></i><i></i></div>
    <div class="in">
      <div class="brandrow" data-a style="--d:0">${LOGO}</div>
      ${E("inc.eb", "Genesy · inteligência imobiliária", "eb", 1)}
      ${E("inc.t", "Inteligência imobiliária\nque termina em venda.", "h1 sv in-shine", 2)}
      ${E("inc.s", "Preparado para {cliente}.", "lead", 3)}
      ${E("inc.d", "{hoje}", "muted foot", 4)}
    </div>
    <div class="in-capa-g deco" data-a style="--d:2">
      <div class="in-halo"></div>
      <div class="in-ring r1"></div><div class="in-ring r2"><i></i></div><div class="in-ring r3"><i></i></div>
      ${gVidro("gcapa", "in-g")}
    </div>`,
  },
  {
    id: "in-iceberg",
    nome: "O que não aparece",
    html: `<div class="in-aura dim"><i></i><i></i></div><div class="in"><div class="two in-two-ice">
      <div>
        ${E("ice.eb", "O que não aparece", "eb", 0)}
        ${E("ice.t", "O anúncio é a parte que todo mundo vê.", "h2", 1)}
        ${E("ice.s", "Subir uma campanha qualquer agência sobe. O que faz o imóvel vender está embaixo dela, e é aí que a Genesy trabalha.", "lead", 2)}
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="in-ice">
        <svg viewBox="0 0 640 680" aria-hidden="true">
          <defs>
            <linearGradient id="in-ice-w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8fb6cf" stop-opacity=".16"/><stop offset="1" stop-color="#8fb6cf" stop-opacity="0"/></linearGradient>
            <linearGradient id="in-ice-b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset=".55" stop-color="#cfe0ea" stop-opacity=".04"/><stop offset="1" stop-color="#cfe0ea" stop-opacity=".1"/></linearGradient>
          </defs>
          <rect class="agua" x="-40" y="150" width="720" height="560" fill="url(#in-ice-w)"/>
          <path class="topo" d="M250 150 L296 74 L318 92 L344 48 L392 150 Z"/>
          <path class="base" d="M176 150 L464 150 L508 238 L486 352 L522 458 L452 566 L358 652 L262 618 L170 530 L136 408 L158 300 Z" fill="url(#in-ice-b)"/>
          <line class="linha" x1="-40" y1="150" x2="680" y2="150"/>
        </svg>
        <div class="in-icet"><b>Tráfego pago</b><small>o anúncio</small></div>
        ${[
          ["Mercado", "onde e o que está vendendo"],
          ["Comprador", "quem compra e por quê"],
          ["Oferta", "o que dizer, para quem e em que formato"],
          ["Atendimento", "script, cadência e velocidade do corretor"],
          ["Dados", "cada venda ajusta a próxima campanha"],
        ]
          .map(([t, s], i) => `<div class="in-icel" style="--i:${i}"><i></i><span class="g"><b>${t}</b><small>${s}</small></span></div>`)
          .join("")}
      </div></div>
    </div></div>`,
  },
  {
    id: "in-numeros",
    nome: "Quem somos",
    html: `<div class="in"><div class="two in-two-n">
      <div>
        ${E("inn.eb", "Quem somos", "eb", 0)}
        ${E("int.t", "Desde 2017 no marketing.\nDesde 2024, só no mercado imobiliário.", "h2 in-h2q", 1)}
        ${E("int.s", "Escolhemos um mercado só para conhecer de perto o caminho de quem compra imóvel, do anúncio à assinatura.", "lead", 2)}
        <div class="in-nrow">
          <div class="in-n" data-a style="--d:3">${E("inn.v1", "R$ 150 mi+", "in-num sv")}${E("inn.k1", "em VGV gerado para os nossos clientes")}</div>
          <div class="in-n" data-a style="--d:4">${E("inn.v2", "R$ 1 mi+", "in-num sv")}${E("inn.k2", "investido em anúncios sob a nossa gestão")}</div>
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="in-chart">
        ${[22, 34, 30, 48, 62, 84].map((h, i) => `<div class="in-col" style="--h:${h}%;--k:${i}"><i></i></div>`).join("")}
        <svg class="in-arrow" viewBox="0 0 600 420" preserveAspectRatio="none" aria-hidden="true"><path class="ln" d="M20 360 L130 300 L230 320 L330 230 L430 170 L560 50"/><path class="hd" d="M518 46 L564 46 L564 92"/></svg>
      </div></div>
    </div></div>`,
  },
  {
    id: "in-clientes",
    nome: "Clientes",
    html: `<div class="in">
      ${E("inl.eb", "Clientes", "eb", 0)}
      ${E("inl.t", "Quem já trabalha com a Genesy.", "h2", 1)}
    <div class="in-marq" data-a style="--d:2">
      ${[0, 1]
        .map((linha) => {
          const ordem = linha ? [5, 6, 7, 8, 1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7, 8];
          const itens = ordem.map((n) => `<span class="in-logo"><img src="${IMG}/clientes/${n}.webp" alt="" decoding="async" draggable="false"></span>`).join("");
          return `<div class="in-trk${linha ? " rev" : ""}">${itens}${itens}</div>`;
        })
        .join("")}
    </div>
    </div>`,
  },
  {
    id: "in-intel",
    nome: "Inteligência Imobiliária",
    html: `<div class="in">
      ${E("ii.eb", "Inteligência Imobiliária", "eb", 0)}
      ${E("ii.t", "Antes do primeiro real em anúncio, a gente responde quatro perguntas.", "h2 in-h2w", 1)}
      <div class="in-q4">
        ${[
          ["onde", A.pino, "Onde vende", "Bairros que mais vendem, preço do m² e valorização."],
          ["oque", A.predio, "O que vende", "Tipologia, faixa de preço e momento da obra."],
          ["quem", A.pessoas, "Quem compra", "Perfil, origem e o motivo da compra."],
          ["como", A.megafone, "Como vender", "Oferta, formato do anúncio e abordagem do corretor."],
        ]
          .map(([k, ico, t, s], i) => `<div class="g in-qc" data-a data-r style="--d:${i + 2}"><span class="ico">${ico}</span>${E(`ii.${k}`, t, "h3")}${E(`ii.${k}s`, s)}</div>`)
          .join("")}
      </div>
      <div class="in-tick" data-a style="--d:6">
        <span class="in-tickl">Ao vivo no nosso painel</span>
        <div class="in-tickw">
          <p style="--t:0">${E("ii.a1", "Altiplano Cabo Branco vendeu 66 unidades novas em outubro: 23% da capital.")}</p>
          <p style="--t:1">${E("ii.a2", "Aeroclube valorizou 15,4% em 12 meses, com m² de R$ 9.012.")}</p>
          <p style="--t:2">${E("ii.a3", "45% das compras acima de R$ 3 milhões em João Pessoa foram de quem não mora na Paraíba.")}</p>
        </div>
      </div>
      ${E("ii.f", "Fontes: Índice Creci 360° (out/2026), FipeZAP (nov/2026), Jornal do Brás (1º tri/2026).", "in-fonte in-fonte-ii", 7)}
    </div>`,
  },
  {
    id: "in-onde",
    nome: "Onde vende",
    html: `<div class="in"><div class="two in-two-m">
      <div>
        ${E("io.eb", "Onde vende", "eb", 0)}
        ${E("io.t", "Sabemos em que bairro o imóvel vende, e por quanto.", "h2", 1)}
        ${E("io.s", "Cruzamos FipeZAP, Índice Creci 360° e as vendas dos nossos clientes, bairro a bairro. É daí que saem a praça e o público de cada campanha.", "lead", 2)}
        <div class="in-mdados">
          ${dado("io.d1", "R$ 8.459", "é o m² médio anunciado em João Pessoa, com valorização de 6,5% em 12 meses.", "Índice FipeZAP, nov/2026", 3)}
          ${dado("io.d2", "282", "unidades novas vendidas na capital em outubro, somando R$ 199 milhões.", "Índice Creci 360° (Creci-PB), out/2026", 4)}
        </div>
      </div>
      <div class="p3 deco in-p3m" data-a style="--d:2">${mapaMercado()}</div>
    </div></div>`,
  },
  {
    id: "in-oque",
    nome: "O que vende",
    html: `<div class="in">
      ${E("iq.eb", "O que vende", "eb", 0)}
      ${E("iq.t", "Sabemos o que está saindo agora.", "h2", 1)}
      ${E("iq.s", "Produto, faixa de preço e momento da obra mudam o anúncio, a oferta e quem a gente procura.", "lead", 2)}
      <div class="in-oq">
        <div class="g in-oqc" data-a style="--d:3">${E("iq.c1", "Tipologia", "in-oqt")}
          ${barra("Apartamento", 63, 0, true)}${barra("Studio", 27, 1)}
        </div>
        <div class="g in-oqc" data-a style="--d:4">${E("iq.c2", "Quartos", "in-oqt")}
          ${barra("2 quartos", 37, 0, true)}${barra("1 quarto", 35, 1)}${barra("3 quartos", 25, 2)}
        </div>
        <div class="g in-oqc" data-a style="--d:5">${E("iq.c3", "Momento da obra", "in-oqt")}
          ${barra("Em obra", 68, 0, true)}${barra("Pronto", 21, 1)}${barra("Na planta", 12, 2)}
        </div>
        <div class="g in-oqc in-oqd" data-a style="--d:6">
          ${E("iq.v", "58%", "in-num sv")}
          ${E("iq.vs", "das unidades novas vendidas em João Pessoa custavam entre R$ 350 e 700 mil.")}
          ${E("iq.vf", "Índice Creci 360°, set/2026", "in-fonte")}
        </div>
      </div>
      ${E("iq.f", "Participação nas unidades novas vendidas em João Pessoa e Cabedelo. Fonte: Índice Creci 360° (Creci-PB), out/2026.", "in-fonte in-fonte-oq", 7)}
    </div>`,
  },
  {
    id: "in-quem",
    nome: "Quem compra",
    html: `<div class="in">
      ${E("iw.eb", "Quem compra", "eb", 0)}
      ${E("iw.t", "Cada imóvel tem um comprador diferente. A campanha começa por ele.", "h2 in-h2w", 1)}
      <div class="in-pfs">
        <div class="g in-pf" data-a data-r style="--d:2;--pc:#27a3ff"><span class="in-pfe">Investidor</span>${E("iw.p1", "Investidor de fora", "h3")}${E("iw.q1", "Sudeste, estados vizinhos e exterior", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c1", "Studio e 1 quarto na orla, na planta ou em obra")}</dd><dt>Decide por</dt><dd>${E("iw.d1", "Renda de temporada, valorização e confiança na construtora")}</dd></dl></div><div class="g in-pf" data-a data-r style="--d:3;--pc:#27f2e6"><span class="in-pfe">Alto padrão</span>${E("iw.p2", "Quem se muda para JP", "h3")}${E("iw.q2", "Renda alta, de outros estados", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c2", "Apartamentos grandes e casas acima de R$ 3 mi")}</dd><dt>Decide por</dt><dd>${E("iw.d2", "Vista, segurança, localização e qualidade de vida")}</dd></dl></div><div class="g in-pf" data-a data-r style="--d:4;--pc:#fe7b4a"><span class="in-pfe">Moradia</span>${E("iw.p3", "Família local", "h3")}${E("iw.q3", "Paraibanos que trocam de imóvel", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c3", "2 quartos, de R$ 350 a 700 mil")}</dd><dt>Decide por</dt><dd>${E("iw.d3", "Parcela que cabe no bolso, escola e trajeto")}</dd></dl></div><div class="g in-pf" data-a data-r style="--d:5;--pc:#a3e635"><span class="in-pfe">Primeiro imóvel</span>${E("iw.p4", "Sair do aluguel", "h3")}${E("iw.q4", "Renda do Minha Casa, Minha Vida", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c4", "Apartamento compacto na faixa do MCMV")}</dd><dt>Decide por</dt><dd>${E("iw.d4", "Valor da entrada e da parcela")}</dd></dl></div>
      </div>
      <div class="in-pfn" data-a style="--d:6">
        ${E("iw.n", "45%", "in-num sv")}
        ${E("iw.ns", "das compras acima de R$ 3 milhões em João Pessoa foram feitas por quem não mora na Paraíba. Esse comprador chega pelo digital, antes de visitar.")}
        ${E("iw.nf", "Jornal do Brás, 1º tri/2026", "in-fonte")}
      </div>
    </div>`,
  },
  {
    id: "in-oferta",
    nome: "Como vender",
    html: `<div class="in"><div class="two in-two-o">
      <div>
        ${E("ic.eb", "Como vender", "eb", 0)}
        ${E("ic.t", "A oferta nasce dos dados, antes do anúncio.", "h2", 1)}
        ${E("ic.s", "Com bairro, produto e comprador definidos, montamos a oferta: o que dizer, para quem, em que formato e como o corretor atende.", "lead", 2)}
        <div class="in-ler" data-a style="--d:3">
          ${E("ic.lt", "Cada anúncio é lido depois de rodar", "in-lert")}
          <div class="in-chips">${["Gancho", "Formato", "Público", "Custo por lead", "Leads que viraram visita"].map((c, i) => `<span style="--k:${i}">${c}</span>`).join("")}</div>
          ${E("ic.ls", "O que vende vira padrão da próxima campanha. O que não vende sai.", "in-lers")}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="g in-play">
        <div class="in-playh"><span>Exemplo do nosso playbook</span><div class="in-playt">${PERFIS.map((p, i) => `<em class="${i === 0 ? "on" : ""}">${p.etiqueta}</em>`).join("")}</div></div>
        <b class="in-playn">${PERFIS[0].nome}</b>
        <ol>${PERFIS[0].passos.map((p, i) => `<li style="--k:${i}"><span>${i + 1}</span><div><small>${p.k}</small><b>${p.v}</b></div></li>`).join("")}</ol>
        <p class="in-playp">${PERFIS[0].porqueAbordar}</p>
      </div></div>
    </div></div>`,
  },
  {
    id: "in-casos",
    nome: "Casos",
    html: `<div class="in">
      ${E("ik.eb", "Casos", "eb", 0)}
      ${E("ik.t", "Três vendas em que a estratégia pesou mais que a verba.", "h2 in-h2w", 1)}
      <div class="trio in-casos">
        <div class="g" data-a data-r style="--d:2">${E("ik.v1", "R$ 2,7 mi", "in-num sv")}${E("ik.s1", "Apartamento vendido numa campanha de só 20 leads qualificados, com o atendimento desenhado antes do anúncio.")}</div>
        <div class="g" data-a data-r style="--d:3">${E("ik.v2", "R$ 1.100", "in-num sv")}${E("ik.s2", "investidos em anúncios para fechar duas vendas: público, oferta, apresentação e criativos feitos para o comprador certo.")}</div>
        <div class="g" data-a data-r style="--d:4">${E("ik.v3", "R$ 1 mi/mês", "in-num sv")}${E("ik.s3", "durante 4 meses seguidos, numa operação de 2 corretores, depois de construir oferta, público, criativos e canal de captação.")}</div>
      </div>
      ${E("ik.f", "Casos de clientes da Genesy. Nomes preservados.", "in-fonte in-fonte-k", 5)}
    </div>`,
  },
  {
    id: "in-inteligencia",
    nome: "A inteligência por trás",
    html: `<div class="in"><div class="two in-two-i">
      <div>
        ${E("ini.eb", "Ciclo de dados", "eb", 0)}
        ${E("ini.t", "Cada venda ensina a campanha a achar o próximo comprador.", "h2", 1)}
        ${E("ini.s", "Quando o corretor move o lead para visita ou venda no CRM, a plataforma avisa a Meta e o Google na hora. O anúncio passa a procurar gente parecida com quem comprou, não com quem só preencheu o formulário.", "lead", 2)}
        ${dado("ini.d1", "21%", "menos custo por lead qualificado quando o CRM devolve para a Meta quem avançou no funil.", "Meta, teste A/B com 1.031 anunciantes (2025)", 3)}
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="in-loop">
        <svg class="in-loopsvg" viewBox="0 0 520 520" aria-hidden="true">
          <circle class="trk" cx="260" cy="260" r="200"/>
          <circle class="run" cx="260" cy="260" r="200"/>
        </svg>
        ${[
          ["Anúncio", "Meta e Google"],
          ["Lead", "chega no CRM"],
          ["Visita e venda", "o corretor registra"],
          ["Sinal de volta", "quem comprou vira referência"],
        ]
          .map(([t, s], i) => `<div class="g in-lp" style="--i:${i}"><b>${t}</b><small>${s}</small></div>`)
          .join("")}
        ${gVidro("gloop", "in-loopg")}
      </div></div>
    </div></div>`,
  },
  {
    id: "in-sistema",
    nome: "Sistema Genesy",
    html: `<div class="in"><div class="two in-two-s">
      <div>
        ${E("ins.eb", "Metodologia", "eb", 0)}
        ${E("ins.t", "Sistema Genesy", "h2", 1)}
        ${E("ins.l", "Quatro frentes que trabalham juntas, do estudo do mercado à venda registrada.", "lead in-lead-s", 1)}
        <div class="in-pils">
          ${PILARES.map(
            ([t, s], i) =>
              `<div class="in-pil" data-a data-r style="--d:${i + 2}"><span class="in-pn">0${i + 1}</span><div>${E(`ins.p${i + 1}`, t, "h3")}${E(`ins.s${i + 1}`, s)}</div></div>`,
          ).join("")}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="in-orb">
        <div class="in-orb-ring"></div><div class="in-orb-light"></div>
        <div class="in-orb-spin">
          ${["Mercado", "Oferta", "Comercial", "Dados"].map((n, i) => `<div class="in-node" style="--i:${i}"><em><span class="g">${n}</span></em></div>`).join("")}
        </div>
        ${gVidro("gorb", "in-core")}
      </div></div>
    </div></div>`,
  },
  {
    id: "in-plataforma",
    nome: "Plataforma",
    html: `<div class="in"><div class="two">
      <div>
        ${E("inp.eb", "Plataforma", "eb", 0)}
        ${E("inp.t", "O painel que usamos para decidir fica aberto para você.", "h2", 1)}
        <div class="in-difs">
          <div class="in-dif" data-a style="--d:2"><span class="ico">${A.sino}</span>${E("inp.s1", "O lead chega no celular do corretor na hora do cadastro.")}</div>
          <div class="in-dif" data-a style="--d:3"><span class="ico">${A.painel}</span>${E("inp.s2", "Mercado, campanhas, leads, visitas e vendas no mesmo lugar.")}</div>
          <div class="in-dif" data-a style="--d:4"><span class="ico">${A.olho}</span>${E("inp.s3", "Acesso para você e para o seu time, a qualquer hora.")}</div>
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="g in-app">
        <div class="in-apphd"><span class="in-dots"><i></i><i></i><i></i></span><b>Genesy · CRM</b><span class="in-live">ao vivo</span></div>
        <div class="in-kpis">
          <div><small>Leads</small><b class="in-num">214</b></div>
          <div><small>Visitas</small><b class="in-num">38</b></div>
          <div><small>Vendas</small><b class="in-num c-ok">6</b></div>
        </div>
        <div class="in-bars">${[34, 52, 41, 66, 58, 79, 72, 94].map((h, i) => `<i style="--h:${h}%;--k:${i}"></i>`).join("")}</div>
        <div class="in-feed">
          <div class="in-ev" style="--e:0"><span class="in-evi">G</span><div><b>Novo lead</b><small>Residencial Aurora · agora</small></div></div>
          <div class="in-ev" style="--e:1"><span class="in-evi">G</span><div><b>Visita agendada</b><small>Sábado, 10h</small></div></div>
          <div class="in-ev ok" style="--e:2"><span class="in-evi">G</span><div><b>Imóvel vendido</b><small>Venda de R$ 547.000 registrada</small></div></div>
        </div>
      </div></div>
    </div></div>`,
  },
  {
    id: "in-depoimentos",
    nome: "Depoimentos",
    html: `<div class="in"><div class="two in-two-d">
      <div>
        ${E("inr.eb", "Depoimentos", "eb", 0)}
        ${E("inr.t", "O que chega no nosso WhatsApp depois de uma venda.", "h2", 1)}
        ${E("inr.s", "Prints enviados pelos próprios clientes.", "lead", 2)}
      </div>
    </div></div>
    <div class="in-car deco" data-a style="--d:2"><div class="in-car-spin">
      ${Array.from({ length: 10 }, (_, i) => `<div class="in-card" style="--c:${i}"><img src="${IMG}/depoimentos/${i + 1}.webp" alt="" decoding="async" draggable="false"></div>`).join("")}
    </div></div>`,
  },
  {
    id: "in-fim",
    nome: "Encerramento",
    html: `<div class="floor"></div><div class="in-aura"><i></i><i></i><i></i></div>
    <div class="in in-fim">
      ${E("inz.eb", "Próximo passo", "eb", 0)}
      ${E("inz.t", "Obrigado,\n{cliente}.", "h1 sv in-shine", 1)}
      ${E("inz.s", "Se fizer sentido, o próximo passo é um diagnóstico sem custo: o seu mercado, a sua oferta e onde a venda escapa hoje na operação.", "lead", 2)}
      <div class="in-ass" data-a style="--d:3">${E("inz.n", "Lancaster Matos", "in-assn")}${E("inz.c", "Fundador da Genesy · @lancastermatos · genesycompany.com", "in-assc")}</div>
    </div>
    <div class="in-capa-g in-fim-g deco" data-a style="--d:2">
      <div class="in-halo"></div><div class="in-ring r2"><i></i></div><div class="in-ring r3"><i></i></div>
      ${gVidro("gfim", "in-g")}
    </div>`,
  },
];
