/**
 * Apresentação institucional da Genesy, com foco em inteligência imobiliária
 * (pedido do usuário em 29/12/2026: mostrar que a Genesy vai além do tráfego
 * pago). Sequência: capa, o iceberg (o anúncio é a parte que aparece), quem
 * somos, clientes, as quatro perguntas da Inteligência Imobiliária (onde vende,
 * o que vende, quem compra, como vender), casos, ciclo de dados, Sistema
 * Genesy, depoimentos e próximo passo. Sem diagnóstico, preço ou compromisso.
 * 14 slides.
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
 * Inteligência Imobiliária (pedido do usuário em 29/12/2026): mostrar que a
 * Genesy tem os dados, sem expor os números nem prender a apresentação a
 * João Pessoa. Nenhum valor de mercado aparece: o mapa (o do módulo,
 * src/lib/inteligencia/mapa-jp.ts) não tem nome de bairro e marca o lugar do
 * dado; "O que vende" mostra o que analisamos, com gráficos só decorativos. Slides claros (claro: true): o palco clareia aos poucos.
 * Capa: com o Instagram do cliente, as fotos entram na espiral (mesma da
 * proposta); sem fotos, fica o G de vidro. Todos os textos são editáveis.
 */
import { BAIRROS_JP, CABEDELO_PATH } from "@/lib/inteligencia/mapa-jp";
import { E, LOGO, svg, type SlideDef } from "./slides";

const IMG = "/brand/institucional";

const A = {
  pino: svg('<path d="M12 21s-7-6.2-7-11.5A7 7 0 0119 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>'),
  predio: svg('<path d="M4 21V7l8-4 8 4v14M9 21v-4h6v4M8 10h1M12 10h1M16 10h-.01M8 14h1M12 14h1M16 14h-.01"/>'),
  pessoas: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5a5.5 5.5 0 0111 0M16 5.2a3 3 0 010 5.6M17.5 14.2a5.5 5.5 0 013 5.3"/>'),
  megafone: svg('<path d="M3 10v4h3l7 4V6L6 10H3zM16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12"/>'),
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

/** Intensidade de cor por bairro (só visual: os valores não aparecem no slide). */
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
  const pino = (id: string, k: number, dx: number, dy: number, rotulo: string) => {
    const b = BAIRROS_JP.find((x) => x.id === id);
    if (!b) return "";
    const lado = dx >= 0 ? "start" : "end";
    return `<g class="in-mp" style="--k:${k}">
      <line x1="${b.lx}" y1="${b.ly}" x2="${b.lx + dx}" y2="${b.ly + dy}"/>
      <circle class="pu" cx="${b.lx}" cy="${b.ly}" r="4"/><circle class="pt" cx="${b.lx}" cy="${b.ly}" r="2.6"/>
      <rect class="sk" x="${dx >= 0 ? b.lx + dx + 4 : b.lx + dx - 50}" y="${b.ly + dy - 12}" width="46" height="9" rx="4.5"/>
      <text x="${b.lx + dx + (dx >= 0 ? 4 : -4)}" y="${b.ly + dy + 9}" text-anchor="${lado}" class="r">${rotulo}</text>
    </g>`;
  };
  return `<div class="in-mapa">
    <svg viewBox="${MAPA_VB.x} ${MAPA_VB.y} ${MAPA_VB.w} ${MAPA_VB.h}" aria-hidden="true">
      <path class="in-mcab" d="${CABEDELO_PATH}"/>
      ${bairros}
      ${pino("aeroclube", 0, 78, -38, "Valorização em 12 meses")}
      ${pino("altiplano-cabo-branco", 1, 104, 22, "Vendas no mês")}
      ${pino("cabo-branco", 2, 48, -40, "Preço do m²")}
    </svg>
    <div class="in-mleg"><span>Valorização em 12 meses</span><i></i><small>menor</small><small>maior</small></div>
  </div>`;
}

/** As camadas do produto que a Genesy lê: chave, nome, pergunta e o que muda na campanha. */
const CAMADAS: [string, string, string, string][] = [
  ["tipo", "Tipologia", "Apartamento, studio ou casa?", "Público e argumento"],
  ["quartos", "Quartos", "Quantos quartos o comprador procura?", "Perfil do comprador"],
  ["obra", "Momento da obra", "Na planta, em obra ou pronto?", "Oferta e prova"],
  ["preco", "Faixa de preço", "Onde está o volume de compradores?", "Parcela e condição"],
];

/**
 * Prédio de vidro em perspectiva isométrica: cada andar é uma camada de
 * CAMADAS. Os andares acendem um de cada vez (12 s o ciclo), junto com a
 * lista do slide, e a etiqueta ao lado diz o que aquela leitura muda.
 */
function predio() {
  const cx = 230, w = 150, dy = 75, hh = 76, gap = 16, topo = 160;
  const pts = (p: [number, number][]) => p.map(([x, y]) => `${x},${y}`).join(" ");
  const andar = (i: number) => {
    const t = topo + i * (hh + gap);
    const caixa = `<polygon class="fe" points="${pts([[cx - w, t], [cx, t + dy], [cx, t + dy + hh], [cx - w, t + hh]])}"/>
      <polygon class="fd" points="${pts([[cx, t + dy], [cx + w, t], [cx + w, t + hh], [cx, t + dy + hh]])}"/>
      <polygon class="ft" points="${pts([[cx, t - dy], [cx + w, t], [cx, t + dy], [cx - w, t]])}"/>`;
    // Caixilhos: linhas verticais nas duas faces visíveis.
    const linhas = [0.25, 0.5, 0.75]
      .map((f) => `<line x1="${cx - w + w * f}" y1="${t + dy * f}" x2="${cx - w + w * f}" y2="${t + dy * f + hh}"/><line x1="${cx + w * f}" y1="${t + dy - dy * f}" x2="${cx + w * f}" y2="${t + dy - dy * f + hh}"/>`)
      .join("");
    const yEt = t + dy * 0.25 + hh / 2;
    return `<g class="in-fl" style="--i:${i}">${caixa}<g class="cx">${linhas}</g>
      <line class="lk" x1="${cx + w * 0.78}" y1="${yEt}" x2="${cx + w + 70}" y2="${yEt}"/><circle class="pt" cx="${cx + w * 0.78}" cy="${yEt}" r="3"/></g>`;
  };
  // Desenha de baixo para cima: o andar de cima cobre o teto do de baixo.
  const andares = [3, 2, 1, 0].map(andar).join("");
  const etiquetas = CAMADAS.map(([, t, , muda], i) => {
    const y = topo + i * (hh + gap) + dy * 0.25 + hh / 2;
    return `<div class="in-flt" style="--i:${i};top:${y}px;left:${cx + w + 74}px"><small>${t}</small><b>${muda}</b></div>`;
  }).join("");
  return `<div class="in-pr">
    <div class="in-prsh"></div>
    <svg viewBox="0 0 640 660" aria-hidden="true">${andares}<polygon class="in-prt" points="${pts([[cx, topo - dy - 10], [cx + w, topo - 10], [cx, topo + dy - 10], [cx - w, topo - 10]])}"/></svg>
    ${etiquetas}
  </div>`;
}

/** Dado com fonte: número que conta ao entrar, texto curto e a origem. */
const dado = (k: string, v: string, t: string, f: string, d: number) =>
  `<div class="in-dado" data-a data-r style="--d:${d}">${E(`${k}.v`, v, "in-num sv")}${E(`${k}.t`, t)}${E(`${k}.f`, f, "in-fonte")}</div>`;

export const SLIDES_INSTITUCIONAL: SlideDef[] = [
  {
    id: "in-capa",
    nome: "Capa",
    midia: "capa",
    html: `<div class="floor"></div><div class="in-aura"><i></i><i></i><i></i></div>
    <div class="in">
      <div class="brandrow" data-a style="--d:0">${LOGO}</div>
      ${E("inc.eb", "Genesy · inteligência imobiliária", "eb", 1)}
      ${E("inc.t", "Inteligência imobiliária\nque termina em venda.", "h1 sv in-shine", 2)}
      ${E("inc.s", "Preparado para {cliente}.", "lead", 3)}
      ${E("inc.d", "{hoje}", "muted foot", 4)}
    </div>
    <div class="in-capa-m" data-midia="capa"><div class="in-capa-g deco" data-a style="--d:2">
      <div class="in-halo"></div>
      <div class="in-ring r1"></div><div class="in-ring r2"><i></i></div><div class="in-ring r3"><i></i></div>
      ${gVidro("gcapa", "in-g")}
    </div></div>`,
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
      <div class="p3 deco" data-a style="--d:2"><div class="g in-graf">
        <div class="in-grafh"><span>Crescimento</span><small>2017 → hoje</small></div>
        <div class="in-grafa">
          <div class="in-gl3"><i></i><i></i><i></i></div>
          ${[18, 26, 24, 40, 58, 82].map((h, i) => `<div class="in-gcol" style="--h:${h}%;--k:${i}"></div>`).join("")}
          <svg viewBox="0 0 600 300" preserveAspectRatio="none" aria-hidden="true"><polyline points="50,246 150,222 250,228 350,180 450,126 550,54"/></svg>
        </div>
        <div class="in-grafx"><span>2017</span><span></span><span></span><span>2024</span><span></span><span>Hoje</span></div>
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
    claro: true,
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
        <span class="in-tickl">Sinais que acompanhamos</span>
        <div class="in-tickw">
          <p style="--t:0">${E("ii.a1", "Bairro que valoriza acima da média, com o m² ainda abaixo dela.")}</p>
          <p style="--t:1">${E("ii.a2", "A tipologia e a faixa de preço que mais venderam no mês, por região.")}</p>
          <p style="--t:2">${E("ii.a3", "De onde vêm os compradores de cada produto, e o que pesou na compra.")}</p>
        </div>
      </div>
    </div>`,
  },
  {
    id: "in-onde",
    nome: "Onde vende",
    html: `<div class="in"><div class="two in-two-m">
      <div>
        ${E("io.eb", "Onde vende", "eb", 0)}
        ${E("io.t", "Sabemos em que bairro o imóvel vende, e por quanto.", "h2", 1)}
        ${E("io.s", "Cruzamos índices de preço e de vendas com as vendas dos nossos clientes, bairro a bairro, na praça onde a campanha vai rodar.", "lead", 2)}
        <div class="in-caps">
          ${[
            ["io.c1", "Preço do m² e valorização de cada bairro"],
            ["io.c2", "Vendas e lançamentos por região, mês a mês"],
            ["io.c3", "Onde estão os compradores de cada produto"],
          ]
            .map(([k, t], i) => `<div class="in-cap" data-a style="--d:${i + 3}"><i></i>${E(k, t)}</div>`)
            .join("")}
        </div>
        ${E("io.f", "Exemplo do nosso painel. Os números de cada praça ficam com a gente.", "in-fonte in-fonte-m", 6)}
      </div>
      <div class="p3 deco in-p3m" data-a style="--d:2">${mapaMercado()}</div>
    </div></div>`,
  },
  {
    id: "in-oque",
    nome: "O que vende",
    claro: true,
    html: `<div class="in"><div class="two in-two-pr">
      <div>
        ${E("iq.eb", "O que vende", "eb", 0)}
        ${E("iq.t", "Sabemos o que está saindo agora, em cada praça.", "h2", 1)}
        ${E("iq.s", "Lemos o produto camada por camada, todo mês. Cada leitura muda o anúncio, a oferta e quem a gente procura.", "lead", 2)}
        <ol class="in-prl">
          ${CAMADAS.map(([k, t, q], i) => `<li style="--i:${i}" data-a data-r><span>0${i + 1}</span><div>${E(`iq.${k}`, t, "h3")}${E(`iq.${k}q`, q)}</div></li>`).join("")}
        </ol>
      </div>
      <div class="p3 deco in-p3pr" data-a style="--d:2">${predio()}</div>
    </div></div>`,
  },
  {
    id: "in-quem",
    nome: "Quem compra",
    claro: true,
    html: `<div class="in">
      ${E("iw.eb", "Quem compra", "eb", 0)}
      ${E("iw.t", "Cada imóvel tem um comprador diferente. A campanha começa por ele.", "h2 in-h2w", 1)}
      <div class="in-pfs">
        <div class="g in-pf" data-a data-r style="--d:2;--pc:#27a3ff"><span class="in-pfe">Investidor</span>${E("iw.p1", "Investidor", "h3")}${E("iw.q1", "De outras cidades, estados e do exterior", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c1", "Compactos em região turística, na planta ou em obra")}</dd><dt>Decide por</dt><dd>${E("iw.d1", "Renda de aluguel, valorização e confiança na construtora")}</dd></dl></div><div class="g in-pf" data-a data-r style="--d:3;--pc:#27f2e6"><span class="in-pfe">Alto padrão</span>${E("iw.p2", "Quem muda de cidade", "h3")}${E("iw.q2", "Renda alta, em busca de qualidade de vida", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c2", "Apartamentos amplos e casas de alto padrão")}</dd><dt>Decide por</dt><dd>${E("iw.d2", "Localização, segurança, vista e exclusividade")}</dd></dl></div><div class="g in-pf" data-a data-r style="--d:4;--pc:#fe7b4a"><span class="in-pfe">Moradia</span>${E("iw.p3", "Família local", "h3")}${E("iw.q3", "Quem troca de imóvel na própria cidade", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c3", "2 e 3 quartos, com financiamento")}</dd><dt>Decide por</dt><dd>${E("iw.d3", "Parcela, escola e trajeto do dia a dia")}</dd></dl></div><div class="g in-pf" data-a data-r style="--d:5;--pc:#a3e635"><span class="in-pfe">Primeiro imóvel</span>${E("iw.p4", "Sair do aluguel", "h3")}${E("iw.q4", "Renda do Minha Casa, Minha Vida", "in-pfq")}<dl><dt>Compra</dt><dd>${E("iw.c4", "Compactos na faixa do programa")}</dd><dt>Decide por</dt><dd>${E("iw.d4", "Valor da entrada e da parcela")}</dd></dl></div>
      </div>
      <div class="in-pfn2" data-a style="--d:6">
        ${E("iw.nl", "Para cada perfil, mapeamos", "in-oqt")}
        <div class="in-chips">${["De onde vem", "O que pesa na decisão", "Como paga", "Como prefere ser atendido"].map((c, i) => `<span style="--k:${i}">${c}</span>`).join("")}</div>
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
        <div class="in-playh"><span>Como montamos a oferta</span><div class="in-playt">${["Investidor", "Alto padrão", "Moradia", "Primeiro imóvel"].map((p, i) => `<em class="${i === 0 ? "on" : ""}">${p}</em>`).join("")}</div></div>
        <ol>${[
          ["Público", "Quem é esse comprador e onde ele está."],
          ["Argumento", "O que pesa na decisão dele: renda, parcela, localização ou exclusividade."],
          ["Formato", "O tipo de anúncio a que esse perfil responde."],
          ["Atendimento", "Como e em quanto tempo o corretor faz o primeiro contato."],
        ]
          .map(([k, v], i) => `<li style="--k:${i}"><span>${i + 1}</span><div><small>${k}</small><b>${v}</b></div></li>`)
          .join("")}</ol>
        <p class="in-playp">Cada perfil e cada empreendimento têm o seu roteiro.</p>
      </div></div>
    </div></div>`,
  },
  {
    id: "in-casos",
    nome: "Casos",
    claro: true,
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
