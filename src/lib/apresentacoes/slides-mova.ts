/**
 * Apresentação comercial do Mova (Lavie Construções), para fechar com o
 * comprador na reunião. Começa pela Lavie (15 anos), passa por João Pessoa,
 * conceito, lazer, galeria, plantas e termina na condição de entrada. 17 slides.
 *
 * Identidade: a arquitetura do Mova (arcos e varandas curvas em sequência,
 * como ondas) vira a linguagem dos slides — molduras em arco, padrão de arcos
 * ao fundo, a onda do logo desenhada em traço, creme e bordô, serifa clássica.
 * Toda imagem marcada com data-lb abre ampliada por cima do slide (setas
 * passam entre as imagens do slide, Esc fecha).
 *
 * Imagens em public/brand/mova/: renders e plantas do book (PDF de 5 slides).
 * Fotos dos ambientes (site do Studio Anne Furtado) e dos empreendimentos da
 * Lavie (site da Lavie) carregam da origem até virarem arquivos no repositório.
 *
 * Fatos:
 *  - Mova (book): 176 unidades (90 studios, 70 de 1 quarto, 16 de 2 quartos),
 *    4.724,42 m² privativos, 60 vagas, 4 salas comerciais; 1º ao 8º pavimento
 *    com 21 unidades (22,53 a 37,78 m²); 9º com 8 unidades + área comum e piscina.
 *  - Ambientes (site do Studio Anne Furtado): pilares Movimento, Recuperação e Convivência.
 *  - Lavie: 15 anos (Convenção Lavie 2026), 150+ casas de alto padrão, 20+ incorporações (site).
 *  - João Pessoa: +15,15% em 2025, 2ª capital que mais valorizou (FipeZAP; Brasil +6,52%);
 *    imóveis de 1 dormitório +8,05% no país em 2025 (FipeZAP); 1,22 milhão de
 *    turistas de janeiro a setembro de 2026 (PBTur).
 *  - Condição de partida (informada pelo usuário em 11/12/2026): € 3.950 de entrada e € 125 por mês.
 * Todos os textos são editáveis no modo edição. {cliente} = nome completo, {nome} = primeiro nome.
 */
import { E, type SlideDef } from "./slides";

const IMG = "/brand/mova";

const SITE = "https://mova-studio-anne-furtado.contato207080.chatgpt.site/assets";
const LAVIE = "https://lavieconstrucoes.com.br/wp-content/uploads";
/** Fotos ainda carregadas da origem (ver cabeçalho). Chave = nome do arquivo em public/brand/mova/. */
const ORIGEM: Record<string, string> = {
  "academia.webp": `${SITE}/galeria/mova-021.webp`,
  "sauna.webp": `${SITE}/galeria/mova-074.webp`,
  "lounge-piscina.webp": `${SITE}/galeria/mova-199.webp`,
  "beach-station.webp": `${SITE}/revisoes-0312/beach-station-020.webp`,
  "ciclismo.webp": `${SITE}/ciclismo.webp`,
  "banho-chuva.webp": `${SITE}/galeria/mova-213.webp`,
  "flutuacao.webp": `${SITE}/galeria/mova-094.webp`,
  "massagem.webp": `${SITE}/galeria/mova-065.webp`,
  "cobertura.webp": `${SITE}/galeria/mova-203.webp`,
  "lounge.webp": `${SITE}/galeria/mova-179.webp`,
  "bar.webp": `${SITE}/galeria/mova-190.webp`,
  "gourmet.webp": `${SITE}/galeria/mova-030.webp`,
  "lobby.webp": `${SITE}/galeria/mova-004.webp`,
  "coworking.webp": `${SITE}/revisoes-0312/coworking-040.webp`,
  "restaurante.webp": `${SITE}/revisoes-0312/restaurante-029.webp`,
  "mercado.webp": `${SITE}/revisoes-0312/mercadinho-01.webp`,
  "lavanderia.webp": `${SITE}/revisoes-0312/lavanderia-004.webp`,
  "pet.webp": `${SITE}/revisoes-0312/pet-place-01.webp`,
  "corredor.webp": `${SITE}/galeria/mova-010.webp`,
  "areia-dourada.webp": `${LAVIE}/2026/04/01.jpg`,
  "camboinha.webp": `${LAVIE}/2026/11/camboinha.png`,
  "the-well.webp": `${LAVIE}/2026/04/the.png`,
  "burj.webp": `${LAVIE}/2026/03/B_L_FACHADA_C2_FINAL-819x1024.jpg`,
  "arc.webp": `${LAVIE}/2026/11/imovel.png`,
};

const src = (arq: string) => ORIGEM[arq] ?? `${IMG}/${arq}`;
const img = (arq: string, cls = "", alt = "") => `<img class="${cls}" src="${src(arq)}" alt="${alt}" loading="lazy" decoding="async" draggable="false">`;

const LOGO_MOVA = (cls = "") => `<img class="mv-logo ${cls}" src="${IMG}/mova-logo.png" alt="Mova" draggable="false">`;
const LOGO_LAVIE = (cls = "") => `<img class="mv-lavie ${cls}" src="${IMG}/lavie-logo.png" alt="Lavie" draggable="false">`;

/** A onda do logo, em traço fino que se desenha ao entrar. */
const ONDA = (cls = "") =>
  `<svg class="mv-onda ${cls}" viewBox="0 0 600 120" preserveAspectRatio="none" aria-hidden="true"><path d="M2 90 C 80 20, 130 20, 190 80 S 300 140, 360 60 S 470 -10, 540 60 S 580 110, 598 90"/></svg>`;

/** Padrão de arcos ao fundo (as varandas do Mova), bem discreto. */
const ARCOS = (cls = "") => `<div class="mv-arcos ${cls}" aria-hidden="true"></div>`;

/** Cabeçalho fino das páginas internas. */
const topo = (k: string, n: string) =>
  `<div class="mv-top" data-a style="--d:0">${LOGO_MOVA("sm")}<i></i>${E(`${k}.tp`, n, "mv-tag")}<b></b>${E(`${k}.tg`, "Siga o seu movimento", "mv-tag dim")}</div>`;

/** Número com legenda (sobe ao entrar). */
const num = (k: string, v: string, t: string, d: number, cls = "") =>
  `<div class="mv-stat ${cls}" data-a style="--d:${d}">${E(`${k}.v`, v, "mv-num")}${E(`${k}.t`, t, "mv-cap")}</div>`;

const ZOOM = '<span class="mv-zoom" aria-hidden="true"></span>';

/** Foto com legenda; abre ampliada ao clicar. */
const foto = (k: string, arq: string, legenda: string, cls = "", d = 2) =>
  `<figure class="mv-ph ${cls}" data-a data-lb style="--d:${d}">${img(arq, "", legenda)}${ZOOM}${E(k, legenda, "mv-lg", undefined, "figcaption")}</figure>`;

/** Foto grande em moldura de arco; abre ampliada ao clicar. */
const arco = (arq: string, alt: string, cls = "", d = 2) =>
  `<div class="mv-arc ${cls}" data-a data-lb data-lb="${alt}" style="--d:${d}">${img(arq, "", alt)}${ZOOM}</div>`;

export const SLIDES_MOVA: SlideDef[] = [
  {
    id: "mv-capa",
    nome: "Capa",
    html: `<div class="mv-capa">${ARCOS("l")}
      <div class="mv-capa-tx">
        <div data-a style="--d:0">${LOGO_MOVA("lg")}</div>
        ${E("mvc.tg", "Siga o seu movimento", "mv-tag wide", 1)}
        ${ONDA("capa")}
        ${E("mvc.t", "Um ícone\nem Intermares.", "mv-h1 it", 2)}
        ${E("mvc.s", "Preparado para {cliente}", "mv-lead", 3)}
        <div class="mv-capa-ft" data-a style="--d:4">${LOGO_LAVIE("sm")}<i></i>${E("mvc.d", "Lavie Construções · {hoje}", "mv-tag")}</div>
      </div>
      <div class="mv-capa-arc" data-a style="--d:1">${img("fachada.webp", "", "Fachada do Mova")}<div class="mv-capa-sel"><span>Praia de Intermares</span><b>Cabedelo · Paraíba</b></div></div>
      <div class="mv-capa-hint" data-a style="--d:6"><i></i>${E("mvc.h", "Avance com a seta", "mv-tag dim")}</div>
    </div>`,
  },
  {
    id: "mv-lavie",
    nome: "A Lavie",
    html: `<div class="mv-pg">${topo("mvl", "01 · Quem constrói")}${ARCOS("r")}
      <div class="mv-two">
        <div>
          ${E("mvl.eb", "Lavie Construções", "mv-eb", 1)}
          ${E("mvl.t", "15 anos entregando\no que promete.", "mv-h2", 2)}
          ${E("mvl.s", "A Lavie começou construindo casas de alto padrão nos principais condomínios de João Pessoa e Cabedelo. Ficou conhecida pelo acabamento e pela entrega no prazo.", "mv-lead", 3)}
          <div class="mv-stats">
            ${num("mvl.n1", "15", "anos no mercado imobiliário da Paraíba", 4)}
            ${num("mvl.n2", "150+", "casas de alto padrão entregues", 5)}
            ${num("mvl.n3", "20+", "incorporações no portfólio", 6)}
          </div>
        </div>
        <div class="mv-lavie-img">${arco("areia-dourada.webp", "Lavie Areia Dourada", "tall", 2)}<div class="mv-lavie-sel" data-a style="--d:4">${LOGO_LAVIE()}${E("mvl.sel", "Areia Dourada · Cabedelo", "mv-tag")}</div></div>
      </div>
    </div>`,
  },
  {
    id: "mv-portfolio",
    nome: "Portfólio Lavie",
    html: `<div class="mv-pg">${topo("mvp", "01 · Portfólio")}
      <div class="mv-head">
        <div>${E("mvp.eb", "Portfólio", "mv-eb", 1)}${E("mvp.t", "Do litoral de Cabedelo\nao coração de João Pessoa.", "mv-h2", 2)}</div>
        ${E("mvp.s", "Passe o mouse para ver cada empreendimento. Clique para ampliar.", "mv-lead", 3)}
      </div>
      <div class="mv-port">
        ${[
          ["areia-dourada.webp", "Areia Dourada", "Cabedelo · 4 quartos, 172 m²"],
          ["camboinha.webp", "Lavie Camboinha", "Cabedelo · 2 e 3 quartos"],
          ["the-well.webp", "Lavie The Well", "Tambauzinho · 2 e 3 quartos"],
          ["burj.webp", "Burj Lavie", "Tambauzinho · em construção"],
          ["arc.webp", "ARC Space", "Miramar · lançamento"],
        ]
          .map(
            ([arq, nome, info], i) =>
              `<figure class="mv-pc" data-a data-r data-lb="${nome}" style="--d:${i + 3}">${img(arq, "", nome)}<figcaption>${E(`mvp.n${i}`, nome, "mv-pc-n")}${E(`mvp.i${i}`, info, "mv-pc-i")}</figcaption></figure>`,
          )
          .join("")}
      </div>
    </div>`,
  },
  {
    id: "mv-cidade",
    nome: "João Pessoa",
    html: `<div class="mv-pg">${topo("mvj", "02 · Onde fica")}${ARCOS("r")}
      <div class="mv-two r">
        <div>
          ${E("mvj.eb", "João Pessoa", "mv-eb", 1)}
          ${E("mvj.t", "Um litoral\nque valoriza.", "mv-h2", 2)}
          ${E("mvj.s", "Mar de água morna o ano inteiro, orla sem paredão de prédios e uma procura que não para de crescer.", "mv-lead", 3)}
          <div class="mv-stats col">
            ${num("mvj.n1", "1,22 milhão", "de turistas em João Pessoa de janeiro a setembro de 2026", 4)}
            ${num("mvj.n2", "8,05%", "foi quanto os imóveis de 1 quarto valorizaram no Brasil em 2025, a maior alta entre as tipologias", 5)}
          </div>
          ${E("mvj.f", "Fontes: Índice FipeZAP (dez/2025) e PBTur (boletim de set/2026).", "mv-fonte", 6)}
        </div>
        <div class="mv-graf" data-a style="--d:3">
          ${E("mvj.gt", "Valorização dos imóveis em 2025", "mv-tag")}
          <div class="mv-bars">
            <div class="mv-bar hi" style="--h:100%">${E("mvj.b1", "+15,15%", "mv-num sm")}<i></i>${E("mvj.l1", "João Pessoa\n2ª capital do país", "mv-cap")}</div>
            <div class="mv-bar" style="--h:43%">${E("mvj.b2", "+6,52%", "mv-num sm")}<i></i>${E("mvj.l2", "Média do\nBrasil", "mv-cap")}</div>
          </div>
          ${E("mvj.gs", "Mais que o dobro da média nacional.", "mv-gs")}
        </div>
      </div>
    </div>`,
  },
  {
    id: "mv-mova",
    nome: "O Mova",
    html: `<div class="mv-full">${img("aerea.webp", "mv-bg-img pos-r", "Mova visto de cima")}<div class="mv-veil"></div>
      <div class="mv-pg">${topo("mvm", "03 · O Mova")}
        <div class="mv-mova">
          ${E("mvm.eb", "Praia de Intermares", "mv-eb", 1)}
          ${E("mvm.t", "Mova.\nO seu lugar a dois\nminutos do mar.", "mv-h1", 2)}
          ${E("mvm.s", "Arcos brancos, varandas curvas que se repetem como ondas e jardins na fachada. Os ambientes são assinados pelo Studio Anne Furtado.", "mv-lead", 3)}
          <div class="mv-chips" data-a style="--d:4">${E("mvm.c1", "Intermares · Cabedelo", "mv-chip")}${E("mvm.c2", "Studios, 1 e 2 quartos", "mv-chip")}${E("mvm.c3", "Piscina na cobertura", "mv-chip")}</div>
        </div>
      </div>
    </div>`,
  },
  {
    id: "mv-conceito",
    nome: "Conceito",
    html: `<div class="mv-pg">${topo("mvk", "04 · Conceito")}
      <div class="mv-head">
        <div>${E("mvk.eb", "O conceito", "mv-eb", 1)}${E("mvk.t", "Arquitetura para a vida\nde quem se move.", "mv-h2", 2)}</div>
        ${E("mvk.s", "Três pilares organizam o prédio inteiro, do térreo à cobertura.", "mv-lead", 3)}
      </div>
      <div class="mv-pilares">
        ${[
          ["academia.webp", "Movimento", "Academia com boxe e surf balance, sala 360, pilates, funcional e academia ao ar livre."],
          ["sauna.webp", "Recuperação", "Sauna, sala de flutuação, sala de massagem e banho de chuva."],
          ["lounge-piscina.webp", "Convivência", "Piscina com lounge, bar, espaço gourmet, coworking e restaurante."],
        ]
          .map(
            ([arq, t, s], i) =>
              `<div class="mv-pil" data-a data-r style="--d:${i + 3}">${arco(arq, t, "", i + 3)}<span class="mv-pil-k">0${i + 1}</span>${E(`mvk.t${i}`, t, "mv-h3")}${E(`mvk.s${i}`, s, "mv-cap")}</div>`,
          )
          .join("")}
      </div>
    </div>`,
  },
  {
    id: "mv-numeros",
    nome: "O projeto",
    html: `<div class="mv-pg">${topo("mvn", "05 · O projeto")}${ARCOS("r")}
      <div class="mv-two n">
        <div>
          ${E("mvn.eb", "Visão geral", "mv-eb", 1)}
          ${E("mvn.t", "Um projeto completo\npara viver e investir.", "mv-h2 wide", 2)}
          <div class="mv-stats g4">
            ${num("mvn.n1", "176", "unidades residenciais", 3)}
            ${num("mvn.n2", "4.724 m²", "de área privativa", 4)}
            ${num("mvn.n3", "60", "vagas de garagem", 5)}
            ${num("mvn.n4", "4", "salas comerciais no térreo", 6)}
          </div>
          <div class="mv-tipos" data-a style="--d:7">
            ${E("mvn.tt", "Tipologias", "mv-tag")}
            ${[
              ["90", "Studios", 51],
              ["70", "Apartamentos de 1 quarto", 40],
              ["16", "Apartamentos de 2 quartos", 9],
            ]
              .map(
                ([n, t, p], i) =>
                  `<div class="mv-tipo" style="--p:${p}%;--k:${i}">${E(`mvn.q${i}`, String(n), "mv-tipo-n")}${E(`mvn.l${i}`, String(t), "mv-tipo-l")}<div class="mv-tipo-b"><i></i></div><span>${p}%</span></div>`,
              )
              .join("")}
          </div>
        </div>
        <div class="mv-num-img">${arco("fachada-frente.webp", "Fachada do Mova", "tall", 3)}<div class="mv-num-sub" data-a data-lb="Varandas curvas" style="--d:5">${img("balcoes-close.webp", "", "Varandas")}${ZOOM}</div></div>
      </div>
    </div>`,
  },
  {
    id: "mv-movimento",
    nome: "Movimento",
    html: `<div class="mv-split">
      <div class="mv-split-img" data-a data-lb="Academia" style="--d:0">${img("academia.webp", "", "Academia")}${ZOOM}</div>
      <div class="mv-split-tx">${ARCOS("r")}
        ${E("mvv.eb", "01 · Movimento", "mv-eb", 1)}
        ${E("mvv.t", "Do treino ao mar\nsem tirar o carro\nda garagem.", "mv-h2", 2)}
        <ul class="mv-list" data-a style="--d:3">
          ${["Academia com boxe e surf balance", "Sala 360, pilates e funcional", "Academia ao ar livre", "Beach station e guarda-pranchas", "Bicicletário, beach lockers e ducha"].map((t, i) => `<li>${E(`mvv.i${i}`, t)}</li>`).join("")}
        </ul>
        <div class="mv-duo">${foto("mvv.f1", "beach-station.webp", "Beach station", "", 4)}${foto("mvv.f2", "ciclismo.webp", "Movimento ao ar livre", "", 5)}</div>
      </div>
    </div>`,
  },
  {
    id: "mv-recuperacao",
    nome: "Recuperação",
    html: `<div class="mv-pg">${topo("mvr", "02 · Recuperação")}
      <div class="mv-head">
        <div>${E("mvr.eb", "02 · Recuperação", "mv-eb", 1)}${E("mvr.t", "Depois do movimento,\na pausa.", "mv-h2", 2)}</div>
        ${E("mvr.s", "Um circuito de bem-estar dentro do prédio, para o corpo descansar tão bem quanto treina.", "mv-lead", 3)}
      </div>
      <div class="mv-mos m4">
        ${foto("mvr.f1", "banho-chuva.webp", "Banho de chuva", "big", 3)}
        ${foto("mvr.f2", "sauna.webp", "Sauna", "", 4)}
        ${foto("mvr.f3", "flutuacao.webp", "Sala de flutuação", "", 5)}
        ${foto("mvr.f4", "massagem.webp", "Sala de massagem", "", 6)}
      </div>
    </div>`,
  },
  {
    id: "mv-cobertura",
    nome: "Convivência",
    html: `<div class="mv-full">${img("cobertura.webp", "mv-bg-img", "Cobertura")}<div class="mv-veil b"></div>
      <div class="mv-pg">${topo("mvb", "03 · Convivência")}
        <div class="mv-cob">
          ${E("mvb.eb", "03 · Convivência", "mv-eb", 1)}
          ${E("mvb.t", "No alto, a piscina\né de quem mora.", "mv-h1", 2)}
          <div class="mv-trio">
            ${foto("mvb.f1", "lounge.webp", "Lounge da piscina", "", 3)}
            ${foto("mvb.f2", "bar.webp", "Bar", "", 4)}
            ${foto("mvb.f3", "gourmet.webp", "Espaço gourmet", "", 5)}
          </div>
        </div>
      </div>
    </div>`,
  },
  {
    id: "mv-rotina",
    nome: "Dia a dia",
    html: `<div class="mv-pg">${topo("mvd", "06 · Térreo")}
      <div class="mv-head">
        <div>${E("mvd.eb", "Térreo", "mv-eb", 1)}${E("mvd.t", "O dia a dia resolvido\nsem sair do prédio.", "mv-h2", 2)}</div>
        ${E("mvd.s", "Hall, coworking, restaurante, mini market, lavanderia, multi wash, pet place e delivery.", "mv-lead", 3)}
      </div>
      <div class="mv-mos m6">
        ${foto("mvd.f1", "lobby.webp", "Hall", "", 3)}
        ${foto("mvd.f2", "coworking.webp", "Coworking", "", 4)}
        ${foto("mvd.f3", "restaurante.webp", "Restaurante", "", 5)}
        ${foto("mvd.f4", "mercado.webp", "Mini market", "", 6)}
        ${foto("mvd.f5", "lavanderia.webp", "Lavanderia", "", 7)}
        ${foto("mvd.f6", "pet.webp", "Pet place", "", 8)}
      </div>
    </div>`,
  },
  {
    id: "mv-galeria",
    nome: "Galeria",
    html: `<div class="mv-pg">${topo("mvg", "07 · Galeria")}
      <div class="mv-head">
        <div>${E("mvg.eb", "Galeria", "mv-eb", 1)}${E("mvg.t", "Veja de perto.", "mv-h2", 2)}</div>
        ${E("mvg.s", "Clique em qualquer imagem para ampliar e use as setas para passar.", "mv-lead", 3)}
      </div>
      <div class="mv-gal">
        ${[
          ["fachada-9.webp", "Fachada", "v"],
          ["corredor.webp", "Corredor externo", ""],
          ["lounge-piscina.webp", "Lounge da piscina", ""],
          ["cobertura.webp", "Cobertura", "h"],
          ["aerea.webp", "Vista aérea", ""],
          ["banho-chuva.webp", "Banho de chuva", ""],
          ["academia.webp", "Academia", "h"],
        ]
          .map(([arq, t, c], i) => foto(`mvg.f${i}`, arq, t, c, i + 3))
          .join("")}
      </div>
    </div>`,
  },
  {
    id: "mv-planta",
    nome: "Pavimento tipo",
    html: `<div class="mv-pg">${topo("mvt", "08 · Plantas")}
      <div class="mv-head">
        <div>${E("mvt.eb", "Pavimento tipo · 1º ao 8º", "mv-eb", 1)}${E("mvt.t", "21 unidades por andar.", "mv-h2", 2)}</div>
        ${E("mvt.s", "Áreas privativas de 22,53 m² a 37,78 m². Clique na planta para ampliar.", "mv-lead", 3)}
      </div>
      <div class="mv-planta" data-a data-lb="Pavimento tipo · 1º ao 8º" style="--d:3">${img("planta-tipo.webp", "", "Planta do pavimento tipo")}${ZOOM}</div>
      <div class="mv-stats g3 line">
        ${num("mvt.n1", "11", "studios por pavimento", 4)}
        ${num("mvt.n2", "8", "apartamentos de 1 quarto por pavimento", 5)}
        ${num("mvt.n3", "2", "apartamentos de 2 quartos por pavimento", 6)}
      </div>
    </div>`,
  },
  {
    id: "mv-planta-9",
    nome: "Térreo e 9º pavimento",
    html: `<div class="mv-pg">${topo("mvx", "08 · Plantas")}
      <div class="mv-head">
        <div>${E("mvx.eb", "Térreo e cobertura", "mv-eb", 1)}${E("mvx.t", "Embaixo, conveniência.\nNo alto, lazer.", "mv-h2", 2)}</div>
      </div>
      <div class="mv-plantas2">
        <div class="mv-pl2" data-a style="--d:3"><div class="mv-pl2-img" data-lb="Térreo">${img("planta-terreo.webp", "", "Planta do térreo")}${ZOOM}</div>${E("mvx.a", "Térreo", "mv-h3")}${E("mvx.as", "Hall, restaurante, academia, beach lockers, ambiente externo, 4 salas comerciais e 19 vagas.", "mv-cap")}</div>
        <div class="mv-pl2" data-a style="--d:4"><div class="mv-pl2-img" data-lb="9º pavimento">${img("planta-9.webp", "", "Planta do 9º pavimento")}${ZOOM}</div>${E("mvx.b", "9º pavimento", "mv-h3")}${E("mvx.bs", "8 unidades de 22,53 m² a 25,92 m², área comum e área da piscina.", "mv-cap")}</div>
      </div>
    </div>`,
  },
  {
    id: "mv-perfis",
    nome: "Para quem",
    html: `<div class="mv-pg">${topo("mvf", "09 · Para você")}${ARCOS("l")}
      <div class="mv-head">
        <div>${E("mvf.eb", "Para você", "mv-eb", 1)}${E("mvf.t", "Um endereço,\ntrês jeitos de usar.", "mv-h2", 2)}</div>
      </div>
      <div class="mv-perfis">
        ${[
          ["Morar", "Uma base pronta no Brasil para quando decidir voltar, com o dia a dia resolvido no térreo.", "lobby.webp"],
          ["Veranear", "Férias a dois minutos da praia, com academia, piscina e bem-estar no mesmo prédio.", "lounge-piscina.webp"],
          ["Investir", "Patrimônio numa das capitais que mais valorizaram em 2025, na tipologia compacta que mais subiu no país.", "fachada-frente.webp"],
        ]
          .map(
            ([t, s, arq], i) =>
              `<div class="mv-perfil" data-a data-r style="--d:${i + 3}">${img(arq, "mv-perfil-bg", "")}<div class="mv-perfil-tx"><span>0${i + 1}</span>${E(`mvf.t${i}`, t, "mv-h3 big")}${E(`mvf.s${i}`, s, "mv-cap")}</div></div>`,
          )
          .join("")}
      </div>
    </div>`,
  },
  {
    id: "mv-condicao",
    nome: "Condição",
    html: `<div class="mv-cond">
      <div class="mv-cond-tx">${ARCOS("l")}
        ${topo("mvq", "10 · Para começar")}
        ${E("mvq.eb", "Para começar", "mv-eb", 1)}
        ${E("mvq.t", "{nome}, o seu Mova\ncomeça assim:", "mv-h2", 2)}
        <div class="mv-preco">
          <div data-a style="--d:3">${E("mvq.l1", "Entrada", "mv-tag")}${E("mvq.v1", "€ 3.950", "mv-num xl")}</div>
          <i data-a style="--d:4"></i>
          <div data-a style="--d:5">${E("mvq.l2", "Parcelas mensais", "mv-tag")}${E("mvq.v2", "€ 125", "mv-num xl")}</div>
        </div>
        ${E("mvq.s", "Em euro, do jeito de quem vive fora e quer construir patrimônio no Brasil.", "mv-lead", 6)}
        ${E("mvq.n", "Valores de partida. Tabela completa, número de parcelas e unidades disponíveis com a equipe comercial da Lavie.", "mv-fonte", 7)}
      </div>
      <div class="mv-cond-img" data-a style="--d:2">${img("fachada-9.webp", "", "Fachada do Mova")}</div>
    </div>`,
  },
  {
    id: "mv-fim",
    nome: "Próximo passo",
    html: `<div class="mv-full">${img("fachada.webp", "mv-bg-img pos-r", "Mova")}<div class="mv-veil w"></div>
      <div class="mv-pg mv-fim">
        <div data-a style="--d:0">${LOGO_MOVA("lg")}</div>
        ${ONDA("fim")}
        ${E("mvz.t", "{nome}, qual unidade\nvai ser a sua?", "mv-h1 it", 1)}
        <div class="mv-passos">
          ${["Escolha a tipologia e o andar.", "Garanta a unidade com a entrada.", "Acompanhe a obra de onde estiver."]
            .map((t, i) => `<div class="mv-passo" data-a data-r style="--d:${i + 2}"><span>${i + 1}</span>${E(`mvz.p${i}`, t)}</div>`)
            .join("")}
        </div>
        <div class="mv-contato" data-a style="--d:6">${LOGO_LAVIE("sm")}<i></i>${E("mvz.c", "Lavie Construções · (83) 99366-8805 · lavieconstrucoes.com.br", "mv-tag")}</div>
      </div>
    </div>`,
  },
];
