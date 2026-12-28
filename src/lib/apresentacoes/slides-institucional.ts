/**
 * Apresentação institucional da Genesy: trajetória, números, fechamentos dos
 * clientes, clientes, como trabalhamos, Sistema Genesy, plataforma e próximo
 * passo. Sem diagnóstico, preço ou compromisso. 9 slides.
 *
 * Ilustrações desenhadas em código (SVG e CSS), no estilo de vidro da
 * plataforma — G de vidro em camadas (símbolo de public/g-cinza.svg), colunas
 * de vidro, linha do tempo, linhas que se unem, ciclo de dados, órbita dos
 * pilares e painel do CRM. As únicas imagens são as logos dos clientes e os
 * prints dos depoimentos (public/brand/institucional/), a pedido do usuário.
 *
 * Fatos (informados pelo usuário em 09/12/2026 e do site): marketing desde
 * 2017, só mercado imobiliário desde 2024, +R$ 150 milhões em VGV, +R$ 1 milhão
 * em anúncios. Fechamentos: valores dos prints que os clientes mandaram (site).
 * Todos os textos são editáveis no modo edição.
 */
import { E, LOGO, svg, type SlideDef } from "./slides";

const IMG = "/brand/institucional";

const A = {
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
  ["Captação qualificada", "Anúncios, páginas e formulários pensados para quem compra imóvel."],
  ["Alinhamento comercial", "Script, cadência e análise semanal com os corretores."],
  ["Conversão", "Acompanhamos o funil até a visita e mostramos onde a venda escapa."],
  ["Inteligência de dados", "O que vende vira a referência da próxima campanha."],
];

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
      ${E("inc.eb", "Genesy · marketing imobiliário", "eb", 1)}
      ${E("inc.t", "Marketing imobiliário\nque termina em venda.", "h1 sv in-shine", 2)}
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
    id: "in-trajetoria",
    nome: "Trajetória",
    html: `<div class="in-aura dim"><i></i><i></i></div><div class="in">
      ${E("int.eb", "Quem somos", "eb", 0)}
      ${E("int.t", "Desde 2017 no marketing.\nDesde 2024, só no mercado imobiliário.", "h2", 1)}
      ${E("int.s", "Escolhemos um mercado só para conhecer de perto o caminho de quem compra imóvel: do anúncio à visita no plantão.", "lead", 2)}
      <div class="in-tl" data-a style="--d:3">
        <div class="in-tlt"><span></span></div>
        <div class="in-tln" style="--n:0"><i></i>${E("int.a", "2017", "in-tly")}${E("int.as", "Começamos no marketing digital.")}</div>
        <div class="in-tln" style="--n:1"><i></i>${E("int.b", "2024", "in-tly")}${E("int.bs", "Passamos a atender só o mercado imobiliário.")}</div>
        <div class="in-tln on" style="--n:2"><i></i>${E("int.c", "Hoje", "in-tly")}${E("int.cs", "Imobiliárias, incorporadoras, construtoras e corretores.")}</div>
      </div>
    </div>`,
  },
  {
    id: "in-numeros",
    nome: "Números",
    html: `<div class="in"><div class="two in-two-n">
      <div>
        ${E("inn.eb", "Números", "eb", 0)}
        <div class="in-n" data-a style="--d:1">${E("inn.v1", "R$ 150 mi+", "in-num sv")}${E("inn.k1", "em VGV gerado para os nossos clientes")}</div>
        <div class="in-n" data-a style="--d:2">${E("inn.v2", "R$ 1 mi+", "in-num sv")}${E("inn.k2", "investido em anúncios sob a nossa gestão")}</div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="in-chart">
        ${[22, 34, 30, 48, 62, 84].map((h, i) => `<div class="in-col" style="--h:${h}%;--k:${i}"><i></i></div>`).join("")}
        <svg class="in-arrow" viewBox="0 0 600 420" preserveAspectRatio="none" aria-hidden="true"><path class="ln" d="M20 360 L130 300 L230 320 L330 230 L430 170 L560 50"/><path class="hd" d="M518 46 L564 46 L564 92"/></svg>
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
    id: "in-diferenca",
    nome: "Como trabalhamos",
    html: `<div class="in">
      ${E("ind.eb", "Como trabalhamos", "eb", 0)}
      ${E("ind.t", "Lead que ninguém atende não vira venda.", "h2", 1)}
      ${E("ind.s", "Por isso o nosso trabalho não termina quando o formulário chega.", "lead", 2)}
      <div class="in-flow" data-a style="--d:2">
        <div class="in-fltrk"><i></i></div>
        ${["Anúncio", "Lead", "Atendimento", "Visita", "Venda"].map((n, i) => `<span class="in-fln" style="--n:${i}">${n}</span>`).join("")}
      </div>
      <div class="trio in-trio">
        <div class="g" data-a data-r style="--d:3">${E("ind.1", "Script e cadência de atendimento montados com o seu time.")}</div>
        <div class="g" data-a data-r style="--d:4">${E("ind.2", "Reunião toda semana para ver o que aconteceu com cada lead.")}</div>
        <div class="g" data-a data-r style="--d:5">${E("ind.3", "O que o comercial conta volta para a campanha.")}</div>
      </div>
    </div>`,
  },
  {
    id: "in-integracao",
    nome: "Marketing e comercial juntos",
    html: `<div class="in">
      ${E("ing.eb", "Por que funciona", "eb", 0)}
      ${E("ing.t", "Marketing e comercial juntos vendem mais. As pesquisas dizem quanto.", "h2 in-h2w", 1)}
      <div class="in-ig">
        <div class="g in-merge" data-a style="--d:2">
          <svg viewBox="0 0 620 340" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="in-mg" x1="0" x2="1"><stop offset="0" stop-color="#cfe0ea" stop-opacity=".2"/><stop offset=".55" stop-color="#cfe0ea"/><stop offset="1" stop-color="#9ff0c5"/></linearGradient></defs>
            <g class="in-mgrid"><line x1="0" y1="85" x2="620" y2="85"/><line x1="0" y1="170" x2="620" y2="170"/><line x1="0" y1="255" x2="620" y2="255"/></g>
            <path class="a" d="M10 80 C 120 80, 200 210, 300 230"/>
            <path class="b" d="M10 310 C 120 310, 200 250, 300 230"/>
            <path class="c" d="M300 230 C 400 220, 470 140, 610 30"/>
            <circle class="p" cx="300" cy="230" r="7"/>
          </svg>
          <span class="in-ml m">Marketing</span><span class="in-ml v">Comercial</span><span class="in-ml r">Receita</span>
        </div>
        <div class="in-dados">
          ${dado("ing.d1", "19%", "de crescimento de receita mais rápido quando marketing e vendas trabalham alinhados.", "SiriusDecisions / Forrester", 3)}
          ${dado("ing.d2", "3x", "mais chance de bater a meta de novos clientes com marketing e vendas alinhados.", "Gartner, citado pelo LinkedIn B2B Institute", 4)}
          ${dado("ing.d3", "21x", "mais chance de qualificar o lead quando o contato acontece em até 5 minutos.", "Lead Response Management Study, MIT e InsideSales", 5)}
        </div>
      </div>
    </div>`,
  },
  {
    id: "in-sistema",
    nome: "Sistema Genesy",
    html: `<div class="in"><div class="two in-two-s">
      <div>
        ${E("ins.eb", "Metodologia", "eb", 0)}
        ${E("ins.t", "Sistema Genesy", "h2", 1)}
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
          ${["Captação", "Alinhamento", "Conversão", "Inteligência"].map((n, i) => `<div class="in-node" style="--i:${i}"><em><span class="g">${n}</span></em></div>`).join("")}
        </div>
        ${gVidro("gorb", "in-core")}
      </div></div>
    </div></div>`,
  },
  {
    id: "in-inteligencia",
    nome: "A inteligência por trás",
    html: `<div class="in"><div class="two in-two-i">
      <div>
        ${E("ini.eb", "A inteligência por trás", "eb", 0)}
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
    id: "in-plataforma",
    nome: "Plataforma",
    html: `<div class="in"><div class="two">
      <div>
        ${E("inp.eb", "Plataforma", "eb", 0)}
        ${E("inp.t", "Você vê os mesmos números que a gente.", "h2", 1)}
        <div class="in-difs">
          <div class="in-dif" data-a style="--d:2"><span class="ico">${A.sino}</span>${E("inp.s1", "O lead chega no celular do corretor na hora do cadastro.")}</div>
          <div class="in-dif" data-a style="--d:3"><span class="ico">${A.painel}</span>${E("inp.s2", "Investimento, leads, visitas e vendas no mesmo painel.")}</div>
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
    id: "in-fim",
    nome: "Encerramento",
    html: `<div class="floor"></div><div class="in-aura"><i></i><i></i><i></i></div>
    <div class="in in-fim">
      ${E("inz.eb", "Próximo passo", "eb", 0)}
      ${E("inz.t", "Obrigado,\n{cliente}.", "h1 sv in-shine", 1)}
      ${E("inz.s", "Se fizer sentido, o próximo passo é um diagnóstico da sua operação, sem custo: onde a venda escapa hoje e o que mudar primeiro.", "lead", 2)}
      <div class="in-ass" data-a style="--d:3">${E("inz.n", "Lancaster Matos", "in-assn")}${E("inz.c", "Fundador da Genesy · @lancastermatos · genesycompany.com", "in-assc")}</div>
    </div>
    <div class="in-capa-g in-fim-g deco" data-a style="--d:2">
      <div class="in-halo"></div><div class="in-ring r2"><i></i></div><div class="in-ring r3"><i></i></div>
      ${gVidro("gfim", "in-g")}
    </div>`,
  },
];
