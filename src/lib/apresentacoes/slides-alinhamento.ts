/**
 * Slides do alinhamento comercial: apresentação curta (cerca de 15 minutos) para
 * o time comercial do cliente. Começa pelo diagnóstico que os corretores
 * responderam e mostra, com pesquisas, por que ligar primeiro, responder em até
 * 5 minutos e chegar antes na disputa pela atenção do lead muda a percepção de
 * qualidade do marketing. Termina com o combinado (cadência, abertura da
 * ligação e como medir).
 *
 * Mesmas convenções de slides.ts: data-e = texto editável, data-v = valor
 * calculado pelo engine, data-a = entrada animada, data-r = card que pode
 * aparecer um a um, data-relogio = cronômetro (segundos de partida).
 */
import { E, I, LOGO, svg, type SlideDef } from "./slides";

const A = {
  fone: svg('<path d="M21 16.4v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 011.1 3.6 2 2 0 013.1 1.4h3a2 2 0 012 1.7c.1 1 .4 1.9.7 2.8a2 2 0 01-.5 2.1L7.1 9.2a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.8.7a2 2 0 011.7 2z"/>'),
  relogio: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9 2.5h6"/>'),
  msg: I.comercial,
};

/** Bolha de conversa (texto editável). */
const bolha = (key: string, def: string, lado: "eu" | "ele", d: number, extra = "") =>
  `<div class="al-bub ${lado}" style="--b:${d}">${E(key, def)}${extra}</div>`;

const barra = (k: string, rotulo: string) =>
  `<div class="al-bar" data-alb="${k}"><span>${rotulo}</span><i><s></s></i><b data-v="al-${k}">—</b></div>`;

const RAIO = 84;
const CIRC = (2 * Math.PI * RAIO).toFixed(1);

export const SLIDES_ALINHAMENTO: SlideDef[] = [
  {
    id: "al-capa",
    nome: "Capa",
    html: `<div class="floor"></div>
    <div class="in">
      <div class="brandrow" data-a style="--d:0">${LOGO}<span class="x">—</span><span data-v="logo-cli"></span></div>
      ${E("alc.eb", "Alinhamento comercial", "eb", 1)}
      ${E("alc.t", "Quem atende primeiro,\nvende primeiro.", "h1 sv", 2)}
      ${E("alc.s", "O que o time da {cliente} nos contou, o que os números mostram e o combinado daqui para frente.", "lead", 3)}
      ${E("alc.d", "{hoje} · Genesy Inteligência Imobiliária", "muted foot", 4)}
    </div>
    <div class="al-phonew deco" data-a style="--d:3"><div class="al-phone">
      <div class="al-scr">
        <div class="al-sbar"><span>19:02</span><i></i></div>
        <div class="al-notif g"><span class="al-app">G</span><div><b>Novo lead · agora</b><small>Mariana pediu a tabela do lançamento</small></div></div>
        <div class="al-timer">
          <svg viewBox="0 0 200 200"><circle class="tk" cx="100" cy="100" r="${RAIO}"/><circle class="ar" cx="100" cy="100" r="${RAIO}" stroke-dasharray="${CIRC}" stroke-dashoffset="0" style="--c:${CIRC}"/></svg>
          <div><b data-relogio="0">00:00</b><small>desde o cadastro</small></div>
        </div>
        <div class="al-callbtn"><span>${A.fone}</span>Ligar agora</div>
      </div>
    </div></div>`,
  },
  {
    id: "al-pauta",
    nome: "Como vai ser",
    html: `<div class="in">
      ${E("alp.eb", "Os próximos 15 minutos", "eb", 0)}
      ${E("alp.t", "Marketing traz o lead.\nO primeiro contato decide o que ele vira.", "h2", 1)}
      <div class="trio">
        <div class="g" data-a data-r style="--d:2"><div class="ico">${I.comercial}</div>${E("alp.1", "O que o time respondeu", "h3")}${E("alp.1s", "Qualidade dos leads, tempo de resposta e como começa a conversa.", "al-sub")}</div>
        <div class="g" data-a data-r style="--d:3"><div class="ico">${I.trafego}</div>${E("alp.2", "O que os números mostram", "h3")}${E("alp.2s", "Ligação, os 5 primeiros minutos e a disputa pela atenção do lead.", "al-sub")}</div>
        <div class="g" data-a data-r style="--d:4"><div class="ico">${I.rota}</div>${E("alp.3", "O combinado daqui para frente", "h3")}${E("alp.3s", "Cadência, abertura da ligação e como vamos medir.", "al-sub")}</div>
      </div>
      ${E("alp.f", "Não é cobrança. É o mesmo time olhando para o mesmo número: venda.", "foot", 5)}
    </div>`,
  },
  {
    id: "al-respostas",
    nome: "Respostas dos corretores (preencher)",
    form: true,
    html: `<div class="in">
      ${E("alr.eb", "Diagnóstico · respostas dos corretores", "eb", 0)}
      ${E("alr.t", "Preencha com as respostas do time.", "h2", 1)}
      <div class="qf al-form g" data-a style="--d:2">
        <div class="q"><label>Corretores que responderam</label><input class="fi" data-d="alCorretores" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q al-span"><label>Nota média que o time deu para a qualidade dos leads</label><div class="rng"><input type="range" min="0" max="10" step="0.1" value="5" data-d="alQualidade"><b><span data-v="al-qual">—</span><small> de 10</small></b></div></div>
        <div class="q"><label>Primeiro contato em até 5 min</label><input class="fi" data-d="alR5" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q"><label>Em até 30 min</label><input class="fi" data-d="alR30" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q"><label>Em até 2 horas</label><input class="fi" data-d="alR2h" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q"><label>Mais de 2 horas</label><input class="fi" data-d="alRmais" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q"><label>Começam por mensagem</label><input class="fi" data-d="alMsg" data-kind="int" inputmode="numeric" placeholder="0"></div>
        <div class="q"><label>Começam por ligação</label><input class="fi" data-d="alLig" data-kind="int" inputmode="numeric" placeholder="0"></div>
      </div>
      ${E("alr.n", "Quantos corretores marcaram cada resposta. Este slide fica oculto na apresentação; os números alimentam os slides do diagnóstico.", "note", 3)}
    </div>`,
  },
  {
    id: "al-diagnostico",
    nome: "O que o time respondeu",
    html: `<div class="in">
      ${E("ald.eb", "Diagnóstico · o que o time respondeu", "eb", 0)}
      ${E("ald.t", "{corretores} corretores responderam. Este é o retrato de hoje.", "h2", 1)}
      <div class="al-dg">
        <div class="g al-qcard" data-a style="--d:2">
          ${E("ald.qh", "Qualidade dos leads, na visão do time", "al-lbl")}
          <div class="al-ring" data-alring="qual"><svg viewBox="0 0 200 200"><circle class="tk" cx="100" cy="100" r="${RAIO}"/><circle class="ar" cx="100" cy="100" r="${RAIO}" stroke-dasharray="${CIRC}" stroke-dashoffset="${CIRC}" data-c="${CIRC}"/></svg><div class="num"><b data-v="al-qual">—</b><small>de 10</small></div></div>
          ${E("ald.qs", "Quanto dessa nota depende do primeiro contato? É o que vamos ver agora.", "al-cap")}
        </div>
        <div class="g al-tcard" data-a style="--d:3">
          ${E("ald.th", "Tempo até o primeiro contato", "al-lbl")}
          ${barra("r5", "Até 5 min")}${barra("r30", "Até 30 min")}${barra("r2h", "Até 2 horas")}${barra("rmais", "Mais de 2 horas")}
          ${E("ald.tm", "Meta: todos em até 5 minutos", "al-meta")}
        </div>
        <div class="al-falas">
          ${E("ald.fh", "O que mais apareceu nas respostas", "al-lbl", 4)}
          <div class="g al-fala" data-a style="--d:4">${E("ald.f1", "“O lead não atende.”")}</div>
          <div class="g al-fala" data-a style="--d:5">${E("ald.f2", "“Muitos só querem saber o preço.”")}</div>
          <div class="g al-fala" data-a style="--d:6">${E("ald.f3", "“Mandei mensagem e ficou no visto.”")}</div>
        </div>
      </div>
    </div>`,
  },
  {
    id: "al-contato",
    nome: "Como começa a conversa",
    html: `<div class="in"><div class="two">
      <div>
        ${E("alt.eb", "Diagnóstico · primeiro contato", "eb", 0)}
        ${E("alt.t", "{msg_pct} do time começa a conversa por mensagem.", "h2 al-h2s", 1)}
        <div class="al-split" data-a style="--d:2">
          <div class="al-sb"><i class="m"></i><i class="l"></i></div>
          <div class="al-leg"><div><b data-v="al-msg">—</b><span>${A.msg}Mensagem</span><small data-v="al-msg-n"></small></div><div><b data-v="al-lig">—</b><span>${A.fone}Ligação</span><small data-v="al-lig-n"></small></div></div>
        </div>
        ${E("alt.s", "A mensagem espera a vez no meio de dezenas de conversas. A ligação acontece agora.", "lead", 3)}
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="al-duo">
        <div class="al-mini al-chat">
          <div class="al-mhd"><span class="al-av">M</span><div><b>Mariana</b><small>visto por último às 19:40</small></div></div>
          ${bolha("alt.c1", "Oi, Mariana! Tudo bem? Vi seu cadastro no lançamento.", "eu", 0, '<em class="al-tick">19:31 ✓✓</em>')}
          ${bolha("alt.c2", "Conseguiu ver a tabela que te mandei?", "eu", 1, '<em class="al-tick">21:05 ✓✓</em>')}
          ${E("alt.cx", "Sem resposta", "al-pill crit")}
        </div>
        <div class="al-mini al-call">
          <span class="al-av big">M</span><b class="al-cn">Mariana</b><small>Em ligação · <span data-relogio="134">02:14</span></small>
          <div class="al-wave">${Array.from({ length: 22 }, (_, i) => `<i style="--w:${i}"></i>`).join("")}</div>
          ${E("alt.cv", "Visita marcada: sábado, 10h", "al-pill ok")}
        </div>
      </div></div>
    </div></div>`,
  },
  {
    id: "al-ligar",
    nome: "Ligação × mensagem",
    html: `<div class="in">
      ${E("all.eb", "Ligação × mensagem", "eb", 0)}
      ${E("all.t", "A ligação qualifica. A mensagem acompanha.", "h2", 1)}
      <div class="al-cmp">
        <div class="g al-cc on" data-a data-r style="--d:2"><div class="al-cch"><span class="ico">${A.fone}</span>${E("all.h1", "Na ligação", "h3")}</div>
          <div class="al-li">${I.ok}${E("all.a1", "Em 2 minutos você sabe se é para morar ou investir, quanto tem de entrada e para quando")}</div>
          <div class="al-li">${I.ok}${E("all.a2", "A objeção aparece na hora e é respondida na hora")}</div>
          <div class="al-li">${I.ok}${E("all.a3", "A visita sai marcada na mesma conversa")}</div>
        </div>
        <div class="g al-cc" data-a data-r style="--d:3"><div class="al-cch"><span class="ico">${A.msg}</span>${E("all.h2", "Só na mensagem", "h3")}</div>
          <div class="al-li">${I.x}${E("all.b1", "Cada pergunta espera a próxima vez que ele abrir o WhatsApp")}</div>
          <div class="al-li">${I.x}${E("all.b2", "Você disputa espaço com grupos, família e outros corretores")}</div>
          <div class="al-li">${I.x}${E("all.b3", "Visualizar não é responder: o lead some sem dizer não")}</div>
        </div>
        <div class="al-stk">
          <div class="g al-kpi" data-a data-r style="--d:4">${E("all.v1", "−39%", "al-num c-crit")}${E("all.k1", "de chance de conseguir falar com o lead quando a mensagem vai antes da primeira conversa")}</div>
          <div class="g al-kpi" data-a data-r style="--d:5">${E("all.v2", "2x", "al-num c-ok")}${E("all.k2", "mais conversão quando a mensagem vem depois de uma conversa por telefone")}</div>
        </div>
      </div>
      ${E("all.fn", "Fonte: Velocify, Text Messaging for Better Sales Conversion (3,5 milhões de leads de mais de 400 empresas).", "al-fonte", 6)}
    </div>`,
  },
  {
    id: "al-5min",
    nome: "Os 5 primeiros minutos",
    html: `<div class="in"><div class="two al-two5">
      <div>
        ${E("al5.eb", "Os 5 primeiros minutos", "eb", 0)}
        ${E("al5.t", "Em 5 minutos, o lead ainda está com o anúncio na mão.", "h2 al-h2s", 1)}
        <div class="al-kpis">
          <div class="g al-kpi" data-a style="--d:2">${E("al5.v1", "100x", "al-num sv")}${E("al5.k1", "mais chance de conseguir falar com o lead ligando em até 5 minutos, e não em 30")}</div>
          <div class="g al-kpi" data-a style="--d:3">${E("al5.v2", "21x", "al-num sv")}${E("al5.k2", "mais chance de qualificar o lead no mesmo intervalo")}</div>
          <div class="g al-kpi" data-a style="--d:4">${E("al5.v3", "60x", "al-num sv")}${E("al5.k3", "mais chance de qualificar respondendo na primeira hora do que depois de 24 horas")}</div>
        </div>
        ${E("al5.fn", "Fontes: Lead Response Management Study (MIT e InsideSales, +15 mil leads e +100 mil ligações) e Harvard Business Review, The Short Life of Online Sales Leads (2011).", "al-fonte", 5)}
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="g al-curva">
        <div class="al-chd"><span class="al-sw">${A.relogio}<b data-relogio="0">00:00</b></span>${E("al5.ch", "Chance de qualificar o lead", "al-lbl")}</div>
        <svg viewBox="0 0 600 330" preserveAspectRatio="none">
          <defs><linearGradient id="al-temp" x1="0" x2="1"><stop offset="0" stop-color="#ffb020"/><stop offset=".35" stop-color="#e9c38a"/><stop offset="1" stop-color="#5f7d90"/></linearGradient>
          <linearGradient id="al-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="rgba(255,176,32,.28)"/><stop offset="1" stop-color="rgba(95,125,144,0)"/></linearGradient></defs>
          <g class="al-grid"><line x1="0" y1="80" x2="600" y2="80"/><line x1="0" y1="160" x2="600" y2="160"/><line x1="0" y1="240" x2="600" y2="240"/></g>
          <path class="al-area" d="M0 30 C 50 40, 90 190, 150 200 S 250 262, 300 270 S 400 288, 450 292 S 560 310, 600 312 L600 330 L0 330 Z"/>
          <path class="al-line" d="M0 30 C 50 40, 90 190, 150 200 S 250 262, 300 270 S 400 288, 450 292 S 560 310, 600 312"/>
          <circle class="al-pt hot" cx="2" cy="30" r="9"/><circle class="al-pt" cx="150" cy="200" r="7"/><circle class="al-pt" cx="300" cy="270" r="7"/><circle class="al-pt" cx="450" cy="292" r="7"/><circle class="al-pt cold" cx="598" cy="312" r="7"/>
        </svg>
        <div class="al-xl"><span>5 min</span><span>10 min</span><span>30 min</span><span>1 hora</span><span>24 horas</span></div>
        <div class="al-tag hot">Quente</div><div class="al-tag mid">Esfriando</div><div class="al-tag cold">Frio</div>
      </div></div>
    </div></div>`,
  },
  {
    id: "al-disputa",
    nome: "A disputa pela atenção",
    html: `<div class="in"><div class="two">
      <div>
        ${E("aly.eb", "A disputa pela atenção", "eb", 0)}
        ${E("aly.t", "Quem liga primeiro marca a visita. Quem chega depois disputa atenção.", "h2 al-h2s", 1)}
        <div class="bl" data-a style="--d:2">
          ${E("aly.b1", "O lead se cadastra em mais de um anúncio e conversa com quem aparecer primeiro")}
          ${E("aly.b2", "Quem atendeu antes já tirou as dúvidas, mandou a tabela e marcou a visita")}
          ${E("aly.b3", "Quem chega depois recebe o vácuo, ou um “já estou vendo com outro corretor”")}
        </div>
        <div class="al-duas">
          <div class="g al-kpi sm" data-a style="--d:3">${E("aly.v1", "67%", "al-num sv")}${E("aly.k1", "dos compradores do primeiro imóvel conversaram com um só corretor antes de escolher (77% entre quem já tinha comprado).")}${E("aly.f1", "NAR, Profile of Home Buyers and Sellers 2026", "al-fonte")}</div>
          <div class="g al-kpi sm" data-a style="--d:4">${E("aly.v2", "6h17", "al-num c-warn")}${E("aly.k2", "é o tempo médio de resposta de 1.500 imobiliárias a pedidos online de locação; 20% dos clientes nunca recebem resposta.")}${E("aly.f2", "Plaza, Panorama de Atendimento Imobiliário (2025)", "al-fonte")}</div>
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="al-race">
        <svg class="al-lines" viewBox="0 0 680 560" preserveAspectRatio="none"><path class="a" d="M210 280 C 310 280, 330 95, 430 95"/><path class="b" d="M210 280 C 310 280, 330 280, 430 280"/><path class="c" d="M210 280 C 310 280, 330 465, 430 465"/></svg>
        <div class="g al-lead"><span class="al-av big">M</span><b>Mariana</b><small>cadastrou às 19:02</small></div>
        <div class="g al-cor a"><small>Corretor A · ligou às 19:04</small><span class="al-pill ok">Visita sábado, 10h</span></div>
        <div class="g al-cor b"><small>Corretor B · mensagem às 21:30</small><span class="al-pill warn">Visualizado</span></div>
        <div class="g al-cor c"><small>Corretor C · mensagem no dia seguinte</small><span class="al-pill crit">Sem resposta</span></div>
      </div></div>
    </div></div>`,
  },
  {
    id: "al-percepcao",
    nome: "Lead bom ou lead ruim",
    html: `<div class="in">
      ${E("alq.eb", "Lead bom ou lead ruim?", "eb", 0)}
      ${E("alq.t", "O mesmo lead, dois atendimentos, duas opiniões sobre o marketing.", "h2", 1)}
      <div class="al-lead-chip" data-a style="--d:2"><span class="al-av">M</span>${E("alq.l", "Mariana · cadastrou às 19:02 · mesmo anúncio, mesmo formulário")}</div>
      <div class="al-lanes">
        <div class="g al-lane ok" data-a style="--d:3">
          ${E("alq.ah", "Atendimento A", "al-lbl")}
          <div class="al-steps"><div class="al-st" style="--s:0">${E("alq.a1", "19:04 · Ligação")}</div><div class="al-st" style="--s:1">${E("alq.a2", "4 minutos de conversa: quer morar e tem a entrada")}</div><div class="al-st" style="--s:2">${E("alq.a3", "19:10 · Visita marcada")}</div></div>
          ${E("alq.av", "“Esse lead é bom, está quente.”", "al-verd ok")}
        </div>
        <div class="g al-lane crit" data-a style="--d:4">
          ${E("alq.bh", "Atendimento B", "al-lbl")}
          <div class="al-steps"><div class="al-st" style="--s:0">${E("alq.b1", "21:30 · Mensagem")}</div><div class="al-st" style="--s:1">${E("alq.b2", "Visualizado, sem resposta")}</div><div class="al-st" style="--s:2">${E("alq.b3", "Dia seguinte: “já estou vendo com outro corretor”")}</div></div>
          ${E("alq.bv", "“O marketing está mandando lead frio.”", "al-verd crit")}
        </div>
      </div>
      ${E("alq.f", "O anúncio foi o mesmo. O que mudou foi o primeiro contato, e é ele que volta para o marketing como “qualidade do lead”.", "foot", 6)}
    </div>`,
  },
  {
    id: "al-combinado",
    nome: "O combinado",
    html: `<div class="in">
      ${E("alk.eb", "O combinado", "eb", 0)}
      ${E("alk.t", "A partir de hoje, todo lead segue o mesmo caminho.", "h2", 1)}
      <div class="tl"><div class="trk"><span></span></div>
        ${[
          ["Até 5 minutos", "Ligação. Não atendeu? Mensagem curta dizendo quem é e por que ligou."],
          ["Até 2 horas", "Segunda ligação e um áudio curto no WhatsApp."],
          ["Dias 1 a 3", "Duas ligações por dia: uma de manhã e outra no fim da tarde."],
          ["Até o 7º dia", "No mínimo 6 tentativas antes de dar o lead como perdido, com o motivo no CRM."],
        ]
          .map(([t, s], i) => `<div class="nd" data-a data-r style="--d:${i * 4 + 2}"><div class="g">${E(`alk.t${i + 1}`, t, "h3")}${E(`alk.s${i + 1}`, s)}</div></div>`)
          .join("")}
      </div>
      <div class="strip g" data-a style="--d:16">${I.check}${E("alk.f", "Cada tentativa registrada no CRM e a análise comercial respondida toda semana: é assim que a campanha melhora.")}</div>
    </div>`,
  },
  {
    id: "al-script",
    nome: "Abertura da ligação",
    html: `<div class="in"><div class="two">
      <div>
        ${E("als.eb", "Abertura da ligação", "eb", 0)}
        ${E("als.t", "Os primeiros 30 segundos.", "h2", 1)}
        <div class="bl" data-a style="--d:2">
          ${E("als.b1", "Diga seu nome, a empresa e por que está ligando: ele acabou de pedir")}
          ${E("als.b2", "Três perguntas: morar ou investir, valor de entrada e prazo para comprar")}
          ${E("als.b3", "Feche com duas opções de horário para a visita, não com “quando você pode?”")}
        </div>
      </div>
      <div class="p3 deco" data-a style="--d:2"><div class="g al-roteiro">
        <div class="al-rhd"><span class="al-av">M</span><div><b>Mariana</b><small>Em ligação · <span data-relogio="0">00:00</span></small></div><span class="al-rec"></span></div>
        ${bolha("als.c1", "Oi, Mariana! Aqui é o Rafael, da {cliente}. Você acabou de pedir a tabela do lançamento. Consegue falar dois minutinhos?", "eu", 0)}
        ${bolha("als.l1", "Consigo, pode falar.", "ele", 1)}
        ${bolha("als.c2", "É para morar ou para investir? E você já tem um valor de entrada em mente?", "eu", 2)}
        ${bolha("als.l2", "Para morar. Tenho uns 60 mil.", "ele", 3)}
        ${bolha("als.c3", "Cabe no plano. Tenho horário no sábado às 10h ou no domingo às 15h. Qual fica melhor?", "eu", 4)}
      </div></div>
    </div></div>`,
  },
  {
    id: "al-medir",
    nome: "Como vamos medir",
    html: `<div class="floor"></div><div class="in">
      ${E("alm.eb", "Próximos passos", "eb", 0)}
      ${E("alm.t", "Daqui a 30 dias, comparamos os números.", "h2", 1)}
      <div class="steps">
        <div class="g" data-a data-r style="--d:2">${A.relogio}${E("alm.1", "Primeiro contato em até 5 minutos, para todo lead")}</div>
        <div class="g" data-a data-r style="--d:3">${A.fone}${E("alm.2", "Ligação como primeiro contato em 8 de cada 10 leads")}</div>
        <div class="g" data-a data-r style="--d:4">${I.doc}${E("alm.3", "Análise comercial respondida toda semana, por todo o time")}</div>
      </div>
      ${E("alm.cta", "Combinado?", "cta-big", 5)}
    </div>`,
  },
];
