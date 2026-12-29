/**
 * Slides da apresentação. Cada slide é um template HTML do palco 1600x900.
 *  - Elementos com data-e são textos editáveis (o texto padrão fica em data-def
 *    e aceita variáveis como {cliente}).
 *  - Elementos com data-v recebem valores calculados pelo engine.
 *  - Elementos com data-a entram com animação (--d = ordem).
 */

export interface SlideDef {
  id: string;
  nome: string;
  html: string;
  /** Slides do diagnóstico ao vivo (campos dentro do slide). */
  form?: boolean;
  /** Espaço de imagens enviadas (ver MIDIA_MAX). */
  midia?: string;
  /** Só aparece quando a apresentação inclui social media. */
  social?: boolean;
  /** Slide de fundo claro: o palco clareia aos poucos ao entrar nele (institucional). */
  claro?: boolean;
}

export function attr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Texto editável. */
export function E(key: string, def: string, cls = "", d?: number, tag = "div"): string {
  const anim = d === undefined ? "" : ` data-a style="--d:${d}"`;
  return `<${tag} class="ed ${cls}" data-e="${key}" data-def="${attr(def)}"${anim}></${tag}>`;
}

export const svg = (path: string, cls = "") => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${path}</svg>`;
export const I = {
  alvo: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
  moeda: svg('<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/>'),
  rota: svg('<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a4 4 0 000-8h-4a4 4 0 010-8h6"/>'),
  trafego: svg('<path d="M3 17l5-5 4 4 8-8"/><path d="M14 8h6v6"/>'),
  comercial: svg('<path d="M4 5h16v10H8l-4 4z"/><path d="M8 9h8M8 12h5"/>'),
  criativo: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="2"/><path d="M20 15l-5-5L5 20"/>'),
  landing: svg('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 13h8M8 16h5"/>'),
  social: svg('<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M10.5 9.5l3.5 2.5-3.5 2.5z"/>'),
  play: svg('<path d="M9 7l8 5-8 5z"/>'),
  cresce: svg('<path d="M12 19V5"/><path d="M6 11l6-6 6 6"/>'),
  ok: svg('<path d="M5 12l4 4 10-10"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  check: svg('<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>'),
  doc: svg('<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13l2 2 4-4"/>'),
  rocket: svg('<path d="M5 15c-1 1-2 5-2 5s4-1 5-2M9 15l-3-3c1-4 5-9 12-9 0 7-5 11-9 12z"/><circle cx="14" cy="9" r="1.5"/>'),
  user: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
};

export const LOGO = '<svg class="logo" viewBox="0 0 950.66 213.26" aria-label="Genesy"><use href="#ap-logo"/></svg>';
export const MONO = '<svg viewBox="0 0 697 734.29" aria-hidden="true"><use href="#ap-mono"/></svg>';

const city = (hue: string) => `<svg class="city" viewBox="0 0 290 220" preserveAspectRatio="none" aria-hidden="true">
  <g fill="${hue}"><rect x="10" y="90" width="44" height="130"/><rect x="62" y="40" width="56" height="180"/><rect x="126" y="70" width="40" height="150"/><rect x="172" y="20" width="62" height="200"/><rect x="240" y="100" width="44" height="120"/></g>
  <g fill="rgba(255,240,210,.55)">${Array.from({ length: 18 }, (_, i) => `<rect x="${70 + (i % 3) * 16}" y="${56 + Math.floor(i / 3) * 24}" width="8" height="10"/>`).join("")}${Array.from({ length: 21 }, (_, i) => `<rect x="${182 + (i % 3) * 16}" y="${36 + Math.floor(i / 3) * 24}" width="8" height="10"/>`).join("")}</g>
</svg>`;

const ad = (sky: string, hue: string, cap: string, hl: string, sb: string, pr: string) => `
  <div class="ad"><div class="sky" style="background:${sky}"></div>${city(hue)}<div class="ov"></div>
    <div class="tx"><span class="cap">${cap}</span><div class="hl">${hl}</div><div class="sb">${sb}</div><div class="pr">${pr}</div><div class="cta">Clique para saber mais</div></div>
  </div>`;

const seg = (campo: string, opcoes: [string, string][]) =>
  `<div class="seg" data-d="${campo}">${opcoes.map(([v, l]) => `<button type="button" data-val="${v}">${l}</button>`).join("")}</div>`;

const ring = (key: string, size: number, stroke: number) => {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<div class="apring" data-ring="${key}"><svg width="${size}" height="${size}"><circle class="tk" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle class="ar" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" stroke="currentColor" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${c.toFixed(1)}" data-c="${c.toFixed(1)}"/></svg><div class="num"><b data-v="nota-${key}">—</b>${size > 200 ? "<small>de 100</small>" : ""}</div></div>`;
};

const pilar = (key: string, nome: string, d: number) => `
  <div class="pl g" data-a style="--d:${d}">${ring(key, 110, 9)}
    <div><h5>${nome}</h5><span class="st" data-v="st-${key}">Sem dados</span><p data-v="rs-${key}"></p></div>
  </div>`;

/** Textos padrão usados também no PDF (chave = data-e). */
export const TX: Record<string, string> = {
  "svc.t1": "Gestão de tráfego pago",
  "svc.s1": "Anúncios com foco em lead qualificado, não em lead barato.",
  "svc.t2": "Alinhamento e análise comercial",
  "svc.s2": "Scripts, cadência e análise semanal do funil junto com o seu time.",
  "svc.t3": "Criativos de alta conversão",
  "svc.s3": "Peças que mostram lugar, preço e motivo para clicar.",
  "svc.t4": "Landing pages de lançamentos",
  "svc.s4": "Uma página por lançamento selecionado, feita para virar cadastro.",
  "inc.h1": "Tráfego pago",
  "inc.1.1": "Gestão das campanhas no Meta",
  "inc.1.2": "Públicos por perfil de comprador",
  "inc.1.3": "Otimização por lead qualificado",
  "inc.h2": "Comercial",
  "inc.2.1": "Scripts de atendimento e follow-up",
  "inc.2.2": "Treinamento do time",
  "inc.2.3": "Análise semanal do funil",
  "inc.h3": "Criativos",
  "inc.3.1": "Novas peças todo mês",
  "inc.3.2": "Versões por público",
  "inc.3.3": "Testes de ângulo e oferta",
  "inc.h4": "Landing pages",
  "inc.4.1": "Página para lançamentos selecionados",
  "inc.4.2": "Formulário que qualifica",
  "inc.4.3": "Lead direto no CRM",
  "svc.t5": "Social media",
  "svc.s5": "Perfil ativo toda semana, com posts e vídeos que reforçam os lançamentos.",
  "inc.h5": "Social media",
  "inc.5.1": "8 posts por semana",
  "inc.5.2": "3 vídeos com IA por semana",
  "inc.5.3": "Calendário editorial mensal",
  "soc.eb": "Social media",
  "soc.t": "Um perfil que vende junto com o anúncio.",
  "soc.b1": "8 posts por semana, planejados em calendário editorial",
  "soc.b2": "3 vídeos com IA por semana para Reels e anúncios",
  "soc.b3": "Conteúdo que reforça os lançamentos e aquece quem vê o anúncio",
  "soc.c1": "8 posts por semana",
  "soc.c2": "3 vídeos com IA",
  "inc.f": "Painel na plataforma Genesy · reunião semanal · WhatsApp direto com o time",
  "pla.t1": "Semana 1",
  "pla.s1": "Onboarding, CRM, pixel e scripts adaptados ao seu produto.",
  "pla.t2": "Semana 2",
  "pla.s2": "Campanhas no ar e primeiros leads qualificados chegando.",
  "pla.t3": "Dias 30 a 60",
  "pla.s3": "Atendimento com cadência, visitas e primeiras vendas.",
  "pla.t4": "Mês 3",
  "pla.s4": "Escala nas campanhas que trazem venda.",
  "pla.f": "Toda semana: reunião de análise com o seu time e acesso direto pelo WhatsApp.",
  "fec.1": "Aprovação hoje e contrato por assinatura digital",
  "fec.2": "Onboarding com o seu time em até 48 horas",
  "fec.3": "Campanhas no ar em até 7 dias",
};

export const SLIDES: SlideDef[] = [
  {
    id: "capa",
    nome: "Capa",
    midia: "capa",
    html: `<div class="floor"></div>
    <div class="in">
      <div class="brandrow" data-a style="--d:0">${LOGO}<span class="x">—</span><span data-v="logo-cli"></span></div>
      ${E("capa.eb", "Diagnóstico e plano de vendas", "eb", 1)}
      ${E("capa.t", "Plano de vendas\n{cliente}", "h1 sv", 2)}
      ${E("capa.s", "Raio-X da operação e o plano dos próximos 90 dias, preparado para {decisor}.", "lead", 3)}
      ${E("capa.d", "{hoje} · Genesy Inteligência Imobiliária", "muted foot", 4)}
    </div>
    <div class="panes deco" data-a style="--d:3" data-midia="capa">
      <div class="pane g p-1"><span class="eyebrow">Diagnóstico</span><i class="ln"></i><i class="ln m"></i><i class="ln s"></i>
        <div class="mini-bars"><i style="--h:40%"></i><i style="--h:62%"></i><i style="--h:48%"></i><i style="--h:80%"></i><i style="--h:70%"></i><i style="--h:96%"></i></div></div>
      <div class="pane g p-2"><span class="eyebrow">Plano 90 dias</span><i class="ln"></i><i class="ln s"></i><i class="ln m"></i><i class="ln"></i><i class="ln s"></i></div>
      <div class="pane g p-3 pm">${MONO}</div>
    </div>`,
  },
  {
    id: "combinado",
    nome: "O combinado",
    html: `<div class="in">
      ${E("comb.eb", "Como vai ser", "eb", 0)}
      ${E("comb.t", "Em 40 minutos, você sai daqui com 3 respostas.", "h2", 1)}
      <div class="trio">
        <div class="g" data-a data-r style="--d:2"><div class="ico">${I.alvo}</div>${E("comb.1", "Onde as vendas estão escapando hoje", "h3")}</div>
        <div class="g" data-a data-r style="--d:3"><div class="ico">${I.moeda}</div>${E("comb.2", "Quanto isso custa por mês", "h3")}</div>
        <div class="g" data-a data-r style="--d:4"><div class="ico">${I.rota}</div>${E("comb.3", "O que fazer nos próximos 90 dias, com ou sem a Genesy", "h3")}</div>
      </div>
      ${E("comb.f", "No final, você me diz se faz sentido seguirmos juntos. Não também é uma resposta.", "foot", 5)}
    </div>`,
  },
  {
    id: "quem",
    nome: "Quem somos",
    html: `<div class="in">
      ${E("quem.eb", "Quem está do outro lado", "eb", 0)}
      ${E("quem.t", "Genesy Inteligência Imobiliária.\nSó mercado imobiliário.", "h2", 1)}
      <div class="stats">
        <div class="stat g" data-a data-r style="--d:2">${E("quem.v1", "+R$ 150 mi", "v sv", undefined)}${E("quem.k1", "em vendas geradas para o mercado imobiliário", "k")}</div>
        <div class="stat g" data-a data-r style="--d:3">${E("quem.v2", "+R$ 1 mi", "v sv")}${E("quem.k2", "em mídia gerenciada para clientes", "k")}</div>
        <div class="stat g" data-a data-r style="--d:4">${E("quem.v3", "+4 anos", "v sv")}${E("quem.k3", "atendendo exclusivamente o mercado imobiliário", "k")}</div>
        <div class="stat g" data-a data-r style="--d:5">${E("quem.v4", "+8 anos", "v sv")}${E("quem.k4", "de experiência em marketing", "k")}</div>
      </div>
    </div>
    <div class="mono3d deco" data-a style="--d:3"><div class="g"></div><div class="g">${MONO}</div><i class="ring-o"></i></div>`,
  },
  {
    id: "virada",
    nome: "Lead não falta",
    html: `<div class="in">
      ${E("vir.eb", "O que muda", "eb", 0)}
      ${E("vir.t", "Lead não falta. Falta sistema.", "h2", 1)}
      <div class="vs g" data-a style="--d:2">
        <div class="col" data-r>${E("vir.h1", "Como a maioria trabalha", "hd")}
          ${[1, 2, 3, 4].map((i) => `<div class="it">${I.x}${E(`vir.a${i}`, ["Entrega lead e um relatório de custo por lead", "Marketing de um lado, comercial do outro", "Mede quanto custa o lead", "O lead espera dias pela primeira resposta"][i - 1])}</div>`).join("")}
        </div>
        <div class="col" data-r>${E("vir.h2", "Como a Genesy trabalha", "hd")}
          ${[1, 2, 3, 4].map((i) => `<div class="it">${I.ok}${E(`vir.b${i}`, ["Acompanha o lead até a visita e a venda", "Mesmo plano e mesma reunião semanal para os dois", "Mede quanto custa a visita e a venda", "Lead atendido no mesmo dia, com script testado"][i - 1])}</div>`).join("")}
        </div>
      </div>
    </div>`,
  },
  {
    id: "servicos",
    nome: "O que fazemos",
    html: `<div class="in">
      ${E("svc.eb", "O que fazemos", "eb", 0)}
      ${E("svc.t", "{frentes} frentes trabalhando para o mesmo número: venda.", "h2", 1)}
      <div class="arc">
        ${["trafego", "comercial", "criativo", "landing", "social"]
          .map(
            (ic, i) =>
              `<div class="svc g" data-a data-r${ic === "social" ? " data-social" : ""} style="--d:${i + 2}"><div class="ico">${I[ic as keyof typeof I]}</div>${E(`svc.t${i + 1}`, TX[`svc.t${i + 1}`], "h3")}${E(`svc.s${i + 1}`, TX[`svc.s${i + 1}`])}</div>`,
          )
          .join("")}
      </div>
    </div>`,
  },
  {
    id: "trafego",
    nome: "Tráfego pago",
    html: `<div class="in"><div class="two">
      <div>
        ${E("tra.eb", "Gestão de tráfego pago", "eb", 0)}
        ${E("tra.t", "Anúncio para quem pode comprar, não para quem só gosta de olhar.", "h2", 1)}
        <div class="bl" data-a style="--d:2">
          ${E("tra.b1", "Públicos separados: morador, investidor e brasileiro que mora fora")}
          ${E("tra.b2", "Formulário que filtra renda e momento de compra")}
          ${E("tra.b3", "Otimização pelo lead qualificado, não pelo lead barato")}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="dash g">
        <div class="top"><i class="dot"></i><span>Painel Genesy · Tráfego</span><span>Ilustração</span></div>
        <div class="kp">
          ${[
            ["Investimento", "0,26 20,22 40,24 60,16 80,18 100,10", ""],
            ["Leads", "0,28 20,24 40,20 60,22 80,12 100,8", ""],
            ["Leads qualificados", "0,30 20,26 40,20 60,14 80,10 100,4", "↑"],
            ["Custo por lead qualificado", "0,6 20,10 40,12 60,18 80,22 100,28", "↓"],
          ]
            .map(([l, p, t]) => `<div><small>${l}</small><svg viewBox="0 0 100 34" preserveAspectRatio="none"><polyline points="${p}"/></svg>${t ? `<span class="tr">${t}</span>` : ""}</div>`)
            .join("")}
        </div>
        <div class="chart">
          ${[30, 38, 34, 46, 52, 48, 60, 66, 62, 74, 80, 92]
            .map((h, i) => `<div class="c"><i style="--h:${h}%;transition-delay:${i * 70}ms"></i><i style="--h:${Math.round(h * (0.35 + i * 0.045))}%;transition-delay:${i * 70 + 120}ms"></i></div>`)
            .join("")}
          <svg viewBox="0 0 600 190" preserveAspectRatio="none"><path d="M0 160 C 80 150, 120 140, 180 120 S 300 100, 360 80 S 480 50, 600 20"/></svg>
        </div>
        <div class="leg"><span><i style="background:rgba(255,255,255,.2)"></i>Leads</span><span><i style="background:#b0c4d1"></i>Leads qualificados</span></div>
        <div class="pop g"><b>Novo lead qualificado</b><small>Investidora · entrada disponível · quer comprar em até 6 meses</small><span class="ok">Perfil compatível</span></div>
      </div></div>
    </div></div>`,
  },
  {
    id: "comercial",
    nome: "Alinhamento comercial",
    html: `<div class="in"><div class="two">
      <div>
        ${E("com.eb", "Alinhamento e análise comercial", "eb", 0)}
        ${E("com.t", "O lead chega e alguém responde em minutos, com o script certo.", "h2", 1)}
        <div class="bl" data-a style="--d:2">
          ${E("com.b1", "Scripts de atendimento que já passaram de R$ 150 milhões em vendas")}
          ${E("com.b2", "Cadência de follow-up para quem não atende de primeira")}
          ${E("com.b3", "Análise semanal do funil, corretor por corretor")}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="fun">
        ${[
          ["Lead", "100%"],
          ["Primeiro contato", "84%"],
          ["Visita", "62%"],
          ["Proposta", "44%"],
          ["Venda", "28%"],
        ]
          .map(([n, w]) => `<div class="fs" style="--w:${w}"><span>${n}</span></div>`)
          .join("")}
        <div class="chat g"><b>Corretor · respondeu o lead</b>Oi, Marina! Vi seu cadastro no lançamento. Quer que eu te mande a tabela e as plantas agora?<span class="t">Respondido em 3 minutos</span></div>
      </div></div>
    </div></div>`,
  },
  {
    id: "criativos",
    midia: "criativos",
    nome: "Criativos",
    html: `<div class="in"><div class="two">
      <div>
        ${E("cri.eb", "Criativos de alta conversão", "eb", 0)}
        ${E("cri.t", "Criativo que mostra lugar, preço e motivo para clicar.", "h2", 1)}
        <div class="bl" data-a style="--d:2">
          ${E("cri.b1", "Estrutura validada: localização, promessa, condição e chamada")}
          ${E("cri.b2", "Novas versões todo mês, antes do público cansar")}
          ${E("cri.b3", "Um ângulo para cada público: morar, investir, morar fora")}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="ads" data-midia="criativos">
        ${ad("linear-gradient(170deg,#1b2a36,#5f7d90 60%,#c9a98a)", "#0d1419", "JOÃO PESSOA · ALTIPLANO", "Seu apartamento a 4 minutos do mar", "2 e 3 quartos · 68 a 92 m²", "Entrada de R$ 29 mil")}
        ${ad("linear-gradient(170deg,#141b24,#3c5566 55%,#8fb6cf)", "#0a0f14", "RECIFE · BOA VIAGEM", "Invista onde o aluguel não para", "Studios de 28 m² com rooftop", "Parcelas de R$ 1.890")}
        ${ad("linear-gradient(170deg,#20242b,#6b6f78 55%,#d8c3a5)", "#101215", "FORTALEZA · MEIRELES", "Mora fora? Volte com a chave na mão", "3 suítes · vista para o mar", "Entrada em 36 meses")}
      <span class="tag" style="left:10px;bottom:20px">Exemplos</span></div></div>
    </div></div>`,
  },
  {
    id: "landing",
    midia: "landing",
    nome: "Landing pages",
    html: `<div class="in"><div class="two">
      <div>
        ${E("lp.eb", "Landing pages de lançamentos", "eb", 0)}
        ${E("lp.t", "Cada lançamento com uma página feita para virar cadastro.", "h2", 1)}
        <div class="bl" data-a style="--d:2">
          ${E("lp.b1", "Uma página por lançamento selecionado")}
          ${E("lp.b2", "Abre rápido no celular, onde chega a maior parte dos leads")}
          ${E("lp.b3", "Formulário que qualifica e manda o lead direto para o CRM")}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="lpw">
        <div class="brw g"><div class="bar"><i></i><i></i><i></i><span>genesycompany.com/residencial-exemplo</span></div>
          <div class="vp" data-midia="landing-desk"><div class="pg">
            <div class="hero"><b>Residencial Exemplo</b><small>2 e 3 quartos a 4 minutos do mar</small><em>Quero a tabela</em></div>
            <div class="feat"><div><b>68 m²</b>a partir de</div><div><b>Rooftop</b>com piscina</div><div><b>2028</b>entrega</div></div>
            <div class="plant"></div>
            <div class="form"><i></i><i></i><i></i><em>Receber tabela no WhatsApp</em></div>
          </div></div>
        </div>
        <div class="phone"><div class="vp" data-midia="landing-cel"><div class="pg">
          <div class="hero"><b>Residencial Exemplo</b><small>2 e 3 quartos a 4 minutos do mar</small><em>Quero a tabela</em></div>
          <div class="feat"><div><b>68 m²</b>a partir de</div><div><b>Rooftop</b>com piscina</div><div><b>2028</b>entrega</div></div>
          <div class="form"><i></i><i></i><em>Receber tabela</em></div>
        </div></div></div>
      </div></div>
    </div></div>`,
  },
  {
    id: "social",
    nome: "Social media",
    midia: "social",
    social: true,
    html: `<div class="in"><div class="two">
      <div>
        ${E("soc.eb", TX["soc.eb"], "eb", 0)}
        ${E("soc.t", TX["soc.t"], "h2", 1)}
        <div class="bl" data-a style="--d:2">
          ${E("soc.b1", TX["soc.b1"])}
          ${E("soc.b2", TX["soc.b2"])}
          ${E("soc.b3", TX["soc.b3"])}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="soc">
        <div class="sphone"><div class="sp-top"><span class="sp-av" data-v="avatar">${MONO}</span><div><b data-v="handle"></b><small>Perfil no Instagram</small></div></div>
          <div class="sp-hl"><i></i><i></i><i></i><i></i></div>
          <div class="sp-grid" data-midia="social"><i style="--t:0"></i><i style="--t:1"></i><i style="--t:2"></i><i style="--t:3"></i><i style="--t:4"></i><i style="--t:5"></i><i style="--t:6"></i><i style="--t:7"></i><i style="--t:8"></i></div>
        </div>
        <div class="schip g sc1">${I.criativo}${E("soc.c1", TX["soc.c1"])}</div>
        <div class="schip g sc2">${I.play}${E("soc.c2", TX["soc.c2"])}</div>
        <div class="sgrow g"><span class="up">${I.cresce}</span>${E("soc.g", "Mais alcance e engajamento")}</div>
      </div></div>
    </div></div>`,
  },
  {
    id: "diag",
    nome: "Diagnóstico",
    html: `<div class="in"><div class="two">
      <div>
        ${E("dia.eb", "Diagnóstico ao vivo", "eb", 0)}
        ${E("dia.t", "Agora, a operação da {cliente}.", "h2", 1)}
        ${E("dia.s", "Vamos preencher juntos, com os números de vocês. Leva 5 minutos e o resultado sai aqui mesmo.", "lead", 2)}
        <div class="chips" data-a style="--d:3"><span>Tráfego</span><span>Criativos</span><span>Landing pages</span><span>Comercial</span></div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="scan"><i></i><i></i><i></i><i></i><div class="sw"></div>
        <b style="left:30%;top:24%"></b><b style="left:70%;top:38%;animation-delay:.8s"></b><b style="left:44%;top:72%;animation-delay:1.6s"></b></div></div>
    </div></div>`,
  },
  {
    id: "d-trafego",
    nome: "Diagnóstico: tráfego",
    form: true,
    html: `<div class="in">
      ${E("dt.eb", "Diagnóstico · Tráfego", "eb", 0)}
      ${E("dt.t", "Primeiro, de onde vêm os leads.", "h2", 1)}
      <div class="dgrid">
        <div class="qf g" data-a style="--d:2">
          <div class="q"><span>Vocês investem em tráfego pago hoje?</span>${seg("trafego", [["sim", "Sim"], ["nao", "Não"]])}</div>
          <div class="q" data-se="trafego=sim"><label>Quanto vocês investem por mês em anúncios?</label><div class="money"><input class="fi" data-d="investimento" data-kind="money" inputmode="numeric" placeholder="0"></div></div>
          <div class="q" data-se="trafego=sim"><label>Quantos leads chegam por mês?</label><input class="fi" data-d="leads" data-kind="int" inputmode="numeric" placeholder="0"></div>
          <div class="q" data-se="trafego=sim"><label>De cada 10 leads, quantos têm perfil para comprar?</label><div class="rng"><input type="range" min="0" max="10" step="1" value="5" data-d="qualificados"><b><span data-v="qual">—</span><small> de 10</small></b></div></div>
          <div class="q" data-se="trafego=nao"><label>Quantos leads chegam por mês, de qualquer origem?</label><input class="fi" data-d="leads" data-kind="int" inputmode="numeric" placeholder="0"></div>
          <div class="q" data-se="trafego=nao"><label>Quanto pretendem investir em anúncios por mês?</label><div class="money"><input class="fi" data-d="investimentoPrevisto" data-kind="money" inputmode="numeric" placeholder="0"></div></div>
        </div>
        <div class="ro" data-se="trafego=nao">
          <div class="g warn" data-a style="--d:3"><small>Hoje</small><b>Sem tráfego pago</b><em>Os leads dependem de indicação e portais, sem controle de volume nem de perfil.</em></div>
        </div>
        <div class="ro" data-se="trafego=sim">
          <div class="g" data-a style="--d:3"><small>Custo por lead</small><b data-v="cpl">—</b></div>
          <div class="g" data-a style="--d:4"><small>Custo por lead com perfil de compra</small><b data-v="cplq">—</b></div>
          <div class="g warn" data-a style="--d:5"><small>Verba que vai para leads sem perfil</small><b data-v="semperfil">—</b><em>por mês</em></div>
        </div>
      </div>
    </div>`,
  },
  {
    id: "d-criativos",
    nome: "Diagnóstico: criativos e páginas",
    form: true,
    html: `<div class="in">
      ${E("dc.eb", "Diagnóstico · Criativos e landing pages", "eb", 0)}
      ${E("dc.t", "Agora, o que o cliente vê antes de chamar.", "h2", 1)}
      <div class="qf two-c g mt34" data-a style="--d:2">
        <div class="q" data-se="trafego!=nao"><span>Quantos criativos novos entram no ar por mês?</span>${seg("criativosNovos", [["0-2", "0 a 2"], ["3-5", "3 a 5"], ["6+", "6 ou mais"]])}</div>
        <div class="q" data-se="trafego!=nao"><span>Os anúncios mostram preço ou condição de pagamento?</span>${seg("criativosPreco", [["sempre", "Sempre"], ["as-vezes", "Às vezes"], ["nao", "Não"]])}</div>
        <div class="q" data-se="trafego!=nao"><span>Existe um anúncio diferente para cada público?</span>${seg("criativosPublico", [["sim", "Sim"], ["nao", "Não"]])}</div>
        <div class="q"><span>Cada lançamento tem uma página própria?</span>${seg("landing", [["sim", "Sim"], ["nao", "Não"]])}</div>
        <div class="q" data-se="landing=sim"><span>Vocês sabem quantos visitantes da página viram lead?</span>${seg("landingMede", [["sim", "Sim"], ["nao", "Não"]])}</div>
      </div>
    </div>`,
  },
  {
    id: "d-comercial",
    nome: "Diagnóstico: comercial",
    form: true,
    html: `<div class="in">
      ${E("dm.eb", "Diagnóstico · Comercial", "eb", 0)}
      ${E("dm.t", "Por último, o que acontece depois que o lead chega.", "h2", 1)}
      <div class="qf two-c g" data-a style="--d:2">
        <div class="q"><span>Quanto tempo o lead espera pelo primeiro contato?</span>${seg("resposta", [["5m", "Até 5 min"], ["1h", "Até 1 hora"], ["24h", "Até 24 horas"], ["1d", "Mais de 1 dia"]])}</div>
        <div class="q"><span>Quantas tentativas antes de desistir do lead?</span>${seg("tentativas", [["1", "1"], ["2-3", "2 a 3"], ["4-6", "4 a 6"], ["7+", "7 ou mais"]])}</div>
        <div class="q"><span>Onde ficam os leads?</span>${seg("registro", [["crm", "CRM"], ["planilha", "Planilha ou WhatsApp"], ["nada", "Em lugar nenhum"]])}</div>
        <div class="q"><label>De cada 100 leads, quantos visitam?</label><input class="fi" data-d="visitas" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q"><label><span data-se="trafego!=nao">Vendas por mês com origem em anúncio</span><span data-se="trafego=nao">Vendas por mês</span></label><input class="fi" data-d="vendas" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q"><label>Ticket médio por venda</label><div class="money"><input class="fi" data-d="ticket" data-kind="money" inputmode="numeric" placeholder="0"></div></div>
      </div>
    </div>`,
  },
  {
    id: "saude",
    nome: "Saúde da operação",
    html: `<div class="in">
      ${E("sau.eb", "Resultado do diagnóstico", "eb", 0)}
      ${E("sau.t", "A operação da {cliente} hoje: {nota} de 100.", "h2", 1)}
      <div class="health">
        <div class="big g" data-a style="--d:2">${ring("geral", 260, 16)}<span class="st" data-v="st-geral" style="font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:14px">Sem dados</span></div>
        <div class="pill4">${pilar("trafego", "Tráfego", 3)}${pilar("criativos", "Criativos", 4)}${pilar("landing", "Landing pages", 5)}${pilar("comercial", "Comercial", 6)}</div>
      </div>
    </div>`,
  },
  {
    id: "problemas",
    nome: "Onde a venda escapa",
    html: `<div class="in">
      ${E("pro.eb", "Resultado do diagnóstico", "eb", 0)}
      ${E("pro.t", "Encontramos {problemas} pontos onde a venda escapa.", "h2", 1)}
      <div class="probs" data-v="probs"></div>
      <div class="probs-nota" data-v="probs-nota"></div>
    </div>`,
  },
  {
    id: "custo",
    nome: "Vendas na mesa",
    html: `<div class="in">
      ${E("cus.eb", "Quanto custa deixar como está", "eb", 0)}
      ${E("cus.t", "Hoje, cerca de {perda} em vendas ficam na mesa por mês.", "h2", 1)}
      <div class="costw">
        <div class="blist">
          <div class="g" data-a style="--d:2"><small>Hoje</small><b data-v="ritmo-hoje">—</b><em data-v="ritmo-hoje-vgv"></em></div>
          <div class="g destaque" data-a style="--d:3"><small data-v="ritmo-ajust-rot">Com a operação ajustada</small><b data-v="ritmo-ajust">—</b><em data-v="ritmo-ajust-vgv"></em></div>
          <div class="g" data-a style="--d:4"><small data-v="retorno-rot">Uma venda paga</small><b data-v="retorno">—</b><em data-v="retorno-sub"></em></div>
          ${E("cus.n", "Média da Genesy com a operação ajustada, que leva cerca de {ajuste} para amadurecer. Estimativa com os números desta reunião.", "note", 5)}
        </div>
        <div class="p3"><div class="rampa" data-a style="--d:6"><span><b>Meses 1 a <i data-v="ajuste-n">3</i></b>Ajuste da operação</span><span class="on"><b data-v="ajuste-a-partir">A partir do 4º mês</b><i data-v="rampa-faixa">Operação ajustada</i></span></div><div class="cubes" data-v="cubes">
          <div class="cw"><div class="lb"><small>Hoje</small><b data-v="vgv-atual">—</b></div><div class="cub dim" data-v="cub-a"><i class="fr"></i><i class="rt"></i><i class="tp"></i></div><div class="nm">VGV por mês hoje</div></div>
          <div class="cw"><div class="lb"><small>Com a operação ajustada, em média</small><b data-v="vgv-pot">—</b></div><div class="cub" data-v="cub-b"><i class="fr"></i><i class="rt"></i><i class="tp"></i></div><div class="nm" data-v="vgv-pot-rot">VGV por mês possível</div></div>
        </div></div>
      </div>
    </div>`,
  },
  {
    id: "prova",
    nome: "Resultados",
    html: `<div class="in">
      ${E("prv.eb", "Resultados", "eb", 0)}
      ${E("prv.v", "+R$ 150.000.000", "huge sv", 1)}
      ${E("prv.k", "em vendas geradas para o mercado imobiliário", "lead", 2)}
      ${E("prv.q", "Escreva aqui o depoimento de um cliente, com nome e resultado.", "quote g", 3)}
    </div>`,
  },
  {
    id: "plano",
    nome: "Plano de 90 dias",
    html: `<div class="in">
      ${E("pla.eb", "Plano", "eb", 0)}
      ${E("pla.t", "Os próximos 90 dias da {cliente}.", "h2", 1)}
      <div class="tl"><div class="trk"><span></span></div>
        ${[1, 2, 3, 4]
          .map((n, i) => `<div class="nd" data-a data-r style="--d:${i * 4 + 2}"><div class="g">${E(`pla.t${n}`, TX[`pla.t${n}`], "h3")}${E(`pla.s${n}`, TX[`pla.s${n}`])}</div></div>`)
          .join("")}
      </div>
      <div class="strip g" data-a style="--d:16">${I.check}${E("pla.f", TX["pla.f"])}</div>
    </div>`,
  },
  {
    id: "inclui",
    nome: "O que está incluso",
    html: `<div class="in">
      ${E("inc.eb", "O que está incluso", "eb", 0)}
      ${E("inc.t", "Tudo o que entra na operação.", "h2", 1)}
      <div class="inc">
        ${[1, 2, 3, 4, 5]
          .map(
            (n, i) =>
              `<div class="g" data-a data-r${n === 5 ? " data-social" : ""} style="--d:${i + 2}">${E(`inc.h${n}`, TX[`inc.h${n}`], "h3")}${[1, 2, 3]
                .map((j) => `<div class="ck">${I.ok}${E(`inc.${n}.${j}`, TX[`inc.${n}.${j}`])}</div>`)
                .join("")}</div>`,
          )
          .join("")}
      </div>
      ${E("inc.f", TX["inc.f"], "foot", 6)}
    </div>`,
  },
  {
    id: "investimento",
    nome: "Investimento",
    html: `<div class="in">
      ${E("inv.eb", "Investimento", "eb", 0)}
      ${E("inv.t", "Investimento para a {cliente}.", "h2", 1)}
      <div class="anchor" data-v="anchor" data-a style="--d:2"></div>
      <div class="prices">
        <div class="pc g" data-a data-r style="--d:3">
          ${E("inv.l1", "Mensal", "lb")}
          <div class="val"><span data-v="mensal">—</span><small> /mês</small></div>
          <div class="plus" data-v="comis" hidden></div>
          <div class="st2" data-v="total-mensal"></div>
        </div>
        <div class="pc g best" data-a data-r style="--d:4"><span class="halo"></span>${E("inv.badge", "Melhor condição", "badge")}
          <span class="cond" data-v="cond" hidden>Condição personalizada</span>
          <div class="lb" data-v="lb-integral"></div>
          <div class="st2"><s data-v="riscado"></s></div>
          <div class="val sv" data-v="integral">—</div>
          <div class="plus" data-v="comis" hidden></div>
          <div class="eco" data-v="eco"></div>
          <div class="parc" data-v="parc"></div>
        </div>
      </div>
      <div class="comis-nota" data-v="comis-nota" hidden></div>
      <div class="foot" data-v="validade" style="margin-top:28px"></div>
    </div>`,
  },
  {
    id: "fechar",
    nome: "Próximos passos",
    html: `<div class="floor"></div><div class="in">
      ${E("fec.eb", "Próximos passos", "eb", 0)}
      ${E("fec.t", "Para começar na segunda, {inicio}:", "h2", 1)}
      <div class="steps">
        <div class="g" data-a data-r style="--d:2">${I.doc}${E("fec.1", TX["fec.1"])}</div>
        <div class="g" data-a data-r style="--d:3">${I.user}${E("fec.2", TX["fec.2"])}</div>
        <div class="g" data-a data-r style="--d:4">${I.rocket}${E("fec.3", TX["fec.3"])}</div>
      </div>
      ${E("fec.cta", "Podemos começar?", "cta-big", 5)}
    </div>`,
  },
];
