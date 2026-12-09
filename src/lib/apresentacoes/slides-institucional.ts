/**
 * Apresentação institucional da Genesy: quem somos, números, clientes, a
 * diferença, o Sistema Genesy (metodologia), a plataforma, resultados reais,
 * quem conduz e o próximo passo. Sem diagnóstico, sem preço, sem compromisso.
 * No máximo 10 slides, visual premium: objetos de vidro do site, luz que
 * percorre o vidro, órbita dos pilares, letreiro de clientes e carrossel 3D
 * dos resultados.
 *
 * Números e imagens vêm do site (genesycompany.com): +R$ 150 milhões em VGV,
 * +R$ 1 milhão em anúncios, +20 imobiliárias e incorporadoras, desde 2019.
 * Todos os textos são editáveis no modo edição.
 */
import { E, I, LOGO, svg, type SlideDef } from "./slides";

const IMG = "/brand/institucional";

const A = {
  painel: svg('<rect x="3" y="4" width="18" height="14" rx="2.5"/><path d="M7 14v-3M11 14V9M15 14v-5M8 21h8"/>'),
  time: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0111 0M16 5.2a3 3 0 010 5.6M17.5 13.6A5.2 5.2 0 0120.5 19"/>'),
  dados: svg('<path d="M12 3a9 9 0 109 9"/><path d="M12 7a5 5 0 105 5"/><circle cx="12" cy="12" r="1.3"/><path d="M21 3l-6.5 6.5"/>'),
  seta: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};

/** Objeto de vidro com reflexo de luz que percorre a peça (a máscara é a própria imagem). */
const vidro = (arq: string, cls: string) =>
  `<div class="in-vidro ${cls}" style="--src:url('${IMG}/${arq}')"><img src="${IMG}/${arq}" alt="" draggable="false"><i class="in-sweep"></i></div>`;

const PILARES: [string, string][] = [
  ["Captação qualificada", "Campanhas com linguagem, segmentação e estrutura feitas para o comprador de imóvel."],
  ["Alinhamento comercial", "Marketing e comercial no mesmo ritmo, para cada contato ser aproveitado do jeito certo."],
  ["Conversão", "Acompanhamos o funil e mostramos onde a oportunidade escapa. Mais contratos com o mesmo volume."],
  ["Inteligência de dados", "Cada lead e cada venda voltam para a campanha e afinam a próxima captação."],
];

export const SLIDES_INSTITUCIONAL: SlideDef[] = [
  {
    id: "in-capa",
    nome: "Capa",
    html: `<div class="floor"></div><div class="in-aura"><i></i><i></i><i></i></div>
    <div class="in">
      <div class="brandrow" data-a style="--d:0">${LOGO}</div>
      ${E("inc.eb", "Genesy Inteligência Imobiliária", "eb", 1)}
      ${E("inc.t", "Marketing imobiliário\nque termina em venda.", "h1 sv in-shine", 2)}
      ${E("inc.s", "Uma apresentação preparada para {cliente}.", "lead", 3)}
      ${E("inc.d", "{hoje}", "muted foot", 4)}
    </div>
    <div class="in-capa-g deco" data-a style="--d:2">
      <div class="in-halo"></div>
      <div class="in-ring r1"></div><div class="in-ring r2"><i></i></div>
      ${vidro("g-vidro-branco.webp", "in-g")}
    </div>`,
  },
  {
    id: "in-quem",
    nome: "Quem somos",
    html: `<div class="in-aura dim"><i></i><i></i></div><div class="in"><div class="two">
      <div>
        ${E("inq.eb", "Quem somos", "eb", 0)}
        ${E("inq.t", "Desde 2019, só mercado imobiliário.", "h2", 1)}
        ${E("inq.s", "Unimos estratégia imobiliária, leads qualificados e capacitação comercial para transformar investimento em anúncios em vendas reais.", "lead", 2)}
        <div class="in-chips" data-a style="--d:3">${E("inq.c1", "Imobiliárias", "in-chip")}${E("inq.c2", "Incorporadoras", "in-chip")}${E("inq.c3", "Construtoras", "in-chip")}${E("inq.c4", "Corretores", "in-chip")}</div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="in-predio">
        ${vidro("predio.webp", "in-pr")}
        <div class="in-refl" style="--src:url('${IMG}/predio.webp')"></div>
        <div class="g in-tag t1">${E("inq.t1", "Do litoral às capitais")}</div>
        <div class="g in-tag t2">${E("inq.t2", "Lançamentos, prontos e locação")}</div>
      </div></div>
    </div></div>`,
  },
  {
    id: "in-numeros",
    nome: "Números",
    html: `<div class="in-bgimg" style="--src:url('${IMG}/grafico-de-vidro.webp')"></div><div class="in">
      ${E("inn.eb", "Números", "eb", 0)}
      ${E("inn.t", "Resultado, para nós, se mede em venda.", "h2", 1)}
      <div class="in-nums">
        <div class="in-n in-n1" data-a style="--d:2">${E("inn.v1", "R$ 150 mi+", "in-num sv")}${E("inn.k1", "em valor geral de vendas gerado para o mercado imobiliário")}</div>
        <div class="in-n" data-a style="--d:3">${E("inn.v2", "R$ 1 mi+", "in-num sv")}${E("inn.k2", "gerenciados em anúncios online")}</div>
        <div class="in-n" data-a style="--d:4">${E("inn.v3", "20+", "in-num sv")}${E("inn.k3", "imobiliárias e incorporadoras atendidas")}</div>
        <div class="in-n" data-a style="--d:5">${E("inn.v4", "2019", "in-num-f sv")}${E("inn.k4", "o ano em que começamos, sempre no mercado imobiliário")}</div>
      </div>
    </div>`,
  },
  {
    id: "in-clientes",
    nome: "Clientes",
    html: `<div class="in">
      ${E("inl.eb", "Clientes", "eb", 0)}
      ${E("inl.t", "Quem já vende com a Genesy.", "h2", 1)}
      <div class="in-marq" data-a style="--d:2">
        ${[0, 1]
          .map(
            (linha) =>
              `<div class="in-trk${linha ? " rev" : ""}">${[0, 1]
                .map(() =>
                  (linha ? [5, 6, 7, 8, 1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7, 8])
                    .map((n) => `<span class="in-logo"><img src="${IMG}/clientes/${n}.webp" alt="" draggable="false"></span>`)
                    .join(""),
                )
                .join("")}</div>`,
          )
          .join("")}
      </div>
      ${E("inl.f", "Imobiliárias, incorporadoras e corretores que trocaram o lead barato pela venda.", "foot", 3)}
    </div>`,
  },
  {
    id: "in-diferenca",
    nome: "A diferença",
    html: `<div class="in">
      ${E("ind.eb", "A diferença", "eb", 0)}
      ${E("ind.t", "O mercado entrega lead. A Genesy entrega venda.", "h2", 1)}
      <div class="in-cmp">
        <div class="g in-cc" data-a data-r style="--d:2">
          ${E("ind.h1", "O jeito comum", "in-cch")}
          <div class="in-li">${I.x}${E("ind.a1", "Sucesso medido pelo custo por lead")}</div>
          <div class="in-li">${I.x}${E("ind.a2", "O trabalho termina quando o formulário chega")}</div>
          <div class="in-li">${I.x}${E("ind.a3", "Relatório no fim do mês, sem o comercial na conversa")}</div>
        </div>
        <div class="g in-cc on" data-a data-r style="--d:3">
          ${E("ind.h2", "O jeito Genesy", "in-cch")}
          <div class="in-li">${I.ok}${E("ind.b1", "Sucesso medido por visita e por venda")}</div>
          <div class="in-li">${I.ok}${E("ind.b2", "Acompanhamos o lead até o contrato, junto com o seu time")}</div>
          <div class="in-li">${I.ok}${E("ind.b3", "Reunião semanal, painel em tempo real e WhatsApp direto")}</div>
          <div class="in-funil"><span>Lead</span><i></i><span>Atendimento</span><i></i><span>Visita</span><i></i><span class="v">Venda</span></div>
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
        ${E("ins.t", "Sistema Genesy: quatro pilares em ciclo contínuo.", "h2", 1)}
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
        ${vidro("g-vidro-branco.webp", "in-core")}
      </div></div>
    </div></div>`,
  },
  {
    id: "in-plataforma",
    nome: "Plataforma",
    html: `<div class="in"><div class="two">
      <div>
        ${E("inp.eb", "Diferenciais", "eb", 0)}
        ${E("inp.t", "Do anúncio à venda, tudo num lugar só.", "h2", 1)}
        <div class="in-difs">
          <div class="in-dif" data-a style="--d:2"><span class="ico">${A.painel}</span><div>${E("inp.h1", "Plataforma própria", "h3")}${E("inp.s1", "CRM, lead avisado na hora no celular do corretor e painel da campanha à venda.")}</div></div>
          <div class="in-dif" data-a style="--d:3"><span class="ico">${A.time}</span><div>${E("inp.h2", "Comercial junto", "h3")}${E("inp.s2", "Scripts, cadência e análise semanal com o seu time de vendas.")}</div></div>
          <div class="in-dif" data-a style="--d:4"><span class="ico">${A.dados}</span><div>${E("inp.h3", "Dados que voltam para a campanha", "h3")}${E("inp.s3", "Cada venda registrada ensina a campanha a achar o próximo comprador.")}</div></div>
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="g in-app">
        <div class="in-apphd"><span class="in-dots"><i></i><i></i><i></i></span><b>Genesy · CRM</b><span class="in-live">ao vivo</span></div>
        <div class="in-kpis">
          <div><small>Leads no mês</small><b class="in-num">214</b></div>
          <div><small>Visitas</small><b class="in-num">38</b></div>
          <div><small>Vendas</small><b class="in-num c-ok">6</b></div>
        </div>
        <div class="in-bars">${[34, 52, 41, 66, 58, 79, 72, 94].map((h, i) => `<i style="--h:${h}%;--k:${i}"></i>`).join("")}</div>
        <div class="in-feed">
          <div class="in-ev" style="--e:0"><span class="in-evi">G</span><div><b>Novo lead</b><small>Residencial Aurora · agora</small></div></div>
          <div class="in-ev" style="--e:1"><span class="in-evi">G</span><div><b>Visita agendada</b><small>Sábado, 10h · com o corretor</small></div></div>
          <div class="in-ev ok" style="--e:2"><span class="in-evi">G</span><div><b>Novo imóvel vendido</b><small>Venda de R$ 547.000 registrada</small></div></div>
        </div>
      </div></div>
    </div></div>`,
  },
  {
    id: "in-resultados",
    nome: "Resultados",
    html: `<div class="in">
      ${E("inr.eb", "Resultados", "eb", 0)}
      ${E("inr.t", "Vendas reais, contadas pelos nossos clientes.", "h2 in-h2r", 1)}
      ${E("inr.s", "Cada card é uma conversa com um cliente da Genesy depois de uma venda.", "lead in-lr", 2)}
    </div>
    <div class="in-car deco" data-a style="--d:2"><div class="in-car-spin">
      ${Array.from({ length: 10 }, (_, i) => `<div class="in-card" style="--c:${i}"><img src="${IMG}/resultados/${i + 1}.webp" alt="" draggable="false"></div>`).join("")}
    </div></div>`,
  },
  {
    id: "in-fundador",
    nome: "Quem conduz",
    html: `<div class="in-foto deco" data-a style="--d:1"><img src="${IMG}/lancaster.webp" alt="" draggable="false"></div>
    <div class="in"><div class="in-fund">
      ${E("inf.eb", "Quem conduz", "eb", 0)}
      ${E("inf.t", "Lancaster Matos", "h1 sv in-shine", 1)}
      ${E("inf.c", "Fundador da Genesy", "in-cargo", 2)}
      ${E("inf.s", "À frente da estratégia de cada cliente, com reunião semanal e acesso direto pelo WhatsApp.", "lead", 3)}
      <div class="in-chips" data-a style="--d:4">${E("inf.i1", "@lancastermatos", "in-chip")}${E("inf.i2", "@genesycompany", "in-chip")}</div>
    </div></div>`,
  },
  {
    id: "in-fim",
    nome: "Encerramento",
    html: `<div class="floor"></div><div class="in-aura"><i></i><i></i><i></i></div>
    <div class="in in-fim">
      ${E("inz.eb", "Próximo passo", "eb", 0)}
      ${E("inz.t", "Obrigado,\n{cliente}.", "h1 sv in-shine", 1)}
      ${E("inz.s", "Quando fizer sentido, o próximo passo é um diagnóstico gratuito da sua operação: onde a venda escapa hoje e o que fazer primeiro.", "lead", 2)}
      <div class="in-ct" data-a style="--d:3"><span>genesycompany.com</span><i></i><span>@genesycompany</span></div>
    </div>
    <div class="in-seta deco" data-a style="--d:2">${vidro("seta.webp", "in-st")}</div>`,
  },
];
