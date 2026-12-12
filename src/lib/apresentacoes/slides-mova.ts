/**
 * Apresentação comercial do Mova (Lavie Construções): minimalista e editorial.
 * Uma ideia por slide, fotos grandes, muito respiro, serifa fina. 15 slides.
 *
 * Toda imagem marcada com data-lb abre ampliada por cima do slide (setas
 * passam entre as imagens do slide, Esc fecha).
 *
 * Imagens em public/brand/mova/: renders e plantas do book. Fotos dos
 * ambientes (site do Studio Anne Furtado) e dos empreendimentos da Lavie
 * (site da Lavie) carregam da origem até virarem arquivos no repositório.
 *
 * Fatos: Mova (book): 176 unidades, 22,53 a 37,78 m², 9 pavimentos, 21
 * unidades por andar do 1º ao 8º, piscina no 9º. Lavie: 15 anos (Convenção
 * Lavie 2026), 150+ casas, 20+ incorporações (site). João Pessoa: +15,15% em
 * 2025, 2ª capital (FipeZAP; Brasil +6,52%). Condição de partida (usuário,
 * 11/12/2026): € 3.950 de entrada e € 125 por mês.
 * Textos editáveis no modo edição. {cliente} = nome completo, {nome} = primeiro nome.
 */
import { E, type SlideDef } from "./slides";

const IMG = "/brand/mova";
const SITE = "https://mova-studio-anne-furtado.contato207080.chatgpt.site/assets";
const LAVIE = "https://lavieconstrucoes.com.br/wp-content/uploads";
/** Fotos ainda carregadas da origem. Chave = nome do arquivo em public/brand/mova/. */
const ORIGEM: Record<string, string> = {
  "academia.webp": `${SITE}/galeria/mova-021.webp`,
  "sauna.webp": `${SITE}/galeria/mova-074.webp`,
  "lounge-piscina.webp": `${SITE}/galeria/mova-199.webp`,
  "banho-chuva.webp": `${SITE}/galeria/mova-213.webp`,
  "flutuacao.webp": `${SITE}/galeria/mova-094.webp`,
  "cobertura.webp": `${SITE}/galeria/mova-203.webp`,
  "lounge.webp": `${SITE}/galeria/mova-179.webp`,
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
const LOGO = (cls = "") => `<img class="mv-logo ${cls}" src="${IMG}/mova-logo.png" alt="Mova" draggable="false">`;
const LAVIE_LOGO = `<img class="mv-lavie" src="${IMG}/lavie-logo.png" alt="Lavie" draggable="false">`;

/** Cabeçalho mínimo: logo à esquerda, capítulo numa pílula de vidro à direita. */
const topo = (k: string, cap: string) =>
  `<header class="mv-top claro" data-a style="--d:0">${LOGO("sm")}${E(`${k}.cap`, cap, "mv-cap mv-pill")}</header>`;

/** Fundo dos slides de conteúdo: foto desfocada (gaussiano) e escurecida, por trás do vidro. */
const fundo = (arq: string) => `${img(arq, "mv-fundo", "")}<div class="mv-fundo-veu"></div>`;

/** Foto; clique amplia. */
const foto = (k: string, arq: string, legenda: string, cls = "", d = 2) =>
  `<figure class="mv-ph ${cls}" data-a data-lb style="--d:${d}">${img(arq, "", legenda)}${E(k, legenda, "mv-lg", undefined, "figcaption")}</figure>`;

/** Slide de foto inteira com uma frase. */
const cheio = (id: string, nome: string, k: string, arq: string, titulo: string, sub = "", pos = ""): SlideDef => ({
  id,
  nome,
  html: `<div class="mv-cheio">${img(arq, `mv-bg ${pos}`, nome)}<div class="mv-veu"></div>
    <div class="mv-cheio-tx">
      <div data-a style="--d:0">${LOGO("md claro")}</div>
      ${E(`${k}.t`, titulo, "mv-h1 claro", 1)}
      ${sub ? E(`${k}.s`, sub, "mv-sub claro mv-pill lg", 2) : ""}
    </div>
    <button type="button" class="mv-amp" data-lb="${nome}" data-lb-src="${src(arq)}">Ampliar</button>
  </div>`,
});

/** Número grande com uma palavra embaixo. */
const num = (k: string, v: string, t: string, d: number) => `<div class="mv-num" data-a style="--d:${d}">${E(`${k}.v`, v, "mv-n")}${E(`${k}.t`, t, "mv-cap")}</div>`;

export const SLIDES_MOVA: SlideDef[] = [
  {
    id: "mv-capa",
    nome: "Capa",
    html: `<div class="mv-cheio">${img("fachada.webp", "mv-bg", "Mova")}<div class="mv-veu capa"></div>
      <div class="mv-capa-tx">
        <div data-a style="--d:0">${LOGO("md claro")}</div>
        ${E("mvc.t", "Um ícone\nem Intermares.", "mv-h1 claro xl", 1)}
        ${E("mvc.s", "Preparado para {cliente}", "mv-sub claro mv-pill lg", 2)}
      </div>
      <footer class="mv-foot claro" data-a style="--d:3">${LAVIE_LOGO}${E("mvc.d", "{hoje}", "mv-cap")}</footer>
    </div>`,
  },
  {
    id: "mv-lavie",
    nome: "A Lavie",
    html: `<div class="mv-pg">${fundo("areia-dourada.webp")}${topo("mvl", "Quem constrói")}
      <div class="mv-duas">
        <div class="mv-tx mv-glass" data-a style="--d:1">
          ${E("mvl.t", "Quinze anos\nconstruindo na Paraíba.", "mv-h2", 1)}
          <div class="mv-nums">
            ${num("mvl.n1", "15", "anos", 2)}
            ${num("mvl.n2", "150+", "casas de alto padrão", 3)}
            ${num("mvl.n3", "20+", "incorporações", 4)}
          </div>
          <div class="mv-assina" data-a style="--d:5">${LAVIE_LOGO}</div>
        </div>
        ${foto("mvl.f", "areia-dourada.webp", "Lavie Areia Dourada", "alta", 2)}
      </div>
    </div>`,
  },
  {
    id: "mv-portfolio",
    nome: "Portfólio Lavie",
    html: `<div class="mv-pg">${fundo("the-well.webp")}${topo("mvp", "Portfólio Lavie")}
      ${E("mvp.t", "De Cabedelo a João Pessoa.", "mv-h2 c", 1)}
      <div class="mv-faixa">
        ${[
          ["areia-dourada.webp", "Areia Dourada"],
          ["camboinha.webp", "Lavie Camboinha"],
          ["the-well.webp", "Lavie The Well"],
          ["burj.webp", "Burj Lavie"],
          ["arc.webp", "ARC Space"],
        ]
          .map(([arq, nome], i) => foto(`mvp.n${i}`, arq, nome, "", i + 2))
          .join("")}
      </div>
    </div>`,
  },
  {
    id: "mv-cidade",
    nome: "João Pessoa",
    html: `<div class="mv-pg">${fundo("fachada-9.webp")}${topo("mvj", "Onde fica")}
      <div class="mv-centro mv-glass" data-a style="--d:1">
        ${E("mvj.v", "+15,15%", "mv-n xl", 1)}
        ${E("mvj.t", "Foi quanto os imóveis de João Pessoa valorizaram em 2025.\nA segunda capital do país, mais que o dobro da média nacional.", "mv-sub c", 2)}
        ${E("mvj.f", "Índice FipeZAP, dezembro de 2025", "mv-cap c", 3)}
      </div>
    </div>`,
  },
  cheio("mv-mova", "O Mova", "mvm", "aerea.webp", "A dois minutos\ndo mar.", "Praia de Intermares · ambientes do Studio Anne Furtado", "dir"),
  {
    id: "mv-conceito",
    nome: "Conceito",
    html: `<div class="mv-pg">${fundo("lounge-piscina.webp")}${topo("mvk", "Conceito")}
      ${E("mvk.t", "Três maneiras de viver o mesmo endereço.", "mv-h2 c", 1)}
      <div class="mv-tres">
        ${foto("mvk.f0", "academia.webp", "Movimento", "", 2)}
        ${foto("mvk.f1", "banho-chuva.webp", "Recuperação", "", 3)}
        ${foto("mvk.f2", "lounge-piscina.webp", "Convivência", "", 4)}
      </div>
    </div>`,
  },
  {
    id: "mv-numeros",
    nome: "O projeto",
    html: `<div class="mv-pg">${fundo("fachada-frente.webp")}${topo("mvn", "O projeto")}
      <div class="mv-glass wide" data-a style="--d:1">
      <div class="mv-nums quatro">
        ${num("mvn.n1", "176", "unidades", 1)}
        ${num("mvn.n2", "22 a 38", "m² privativos", 2)}
        ${num("mvn.n3", "9", "pavimentos", 3)}
        ${num("mvn.n4", "60", "vagas", 4)}
      </div>
      <div class="mv-linha" data-a style="--d:5">${E("mvn.s", "Studios e apartamentos de 1 e 2 quartos. Quatro salas comerciais no térreo.", "mv-sub c")}</div>
      </div>
    </div>`,
  },
  cheio("mv-movimento", "Movimento", "mvv", "academia.webp", "Do treino ao mar,\na pé.", "Academia, boxe, surf balance, pilates e beach station"),
  cheio("mv-recuperacao", "Recuperação", "mvr", "banho-chuva.webp", "Depois do movimento,\na pausa.", "Banho de chuva, sauna, flutuação e massagem"),
  cheio("mv-cobertura", "Convivência", "mvb", "cobertura.webp", "No alto,\na piscina.", "Lounge, bar e espaço gourmet na cobertura"),
  {
    id: "mv-rotina",
    nome: "Dia a dia",
    html: `<div class="mv-pg">${fundo("lobby.webp")}${topo("mvd", "Térreo")}
      ${E("mvd.t", "O dia a dia resolvido sem sair do prédio.", "mv-h2 c", 1)}
      <div class="mv-seis">
        ${foto("mvd.f1", "lobby.webp", "Hall", "", 2)}
        ${foto("mvd.f2", "coworking.webp", "Coworking", "", 3)}
        ${foto("mvd.f3", "restaurante.webp", "Restaurante", "", 4)}
        ${foto("mvd.f4", "mercado.webp", "Mini market", "", 5)}
        ${foto("mvd.f5", "lavanderia.webp", "Lavanderia", "", 6)}
        ${foto("mvd.f6", "pet.webp", "Pet place", "", 7)}
      </div>
    </div>`,
  },
  {
    id: "mv-galeria",
    nome: "Galeria",
    html: `<div class="mv-pg">${fundo("cobertura.webp")}${topo("mvg", "Galeria")}
      <div class="mv-gal">
        ${foto("mvg.f0", "fachada-9.webp", "Fachada", "alta", 1)}
        ${foto("mvg.f1", "corredor.webp", "Corredor externo", "", 2)}
        ${foto("mvg.f2", "sauna.webp", "Sauna", "", 3)}
        ${foto("mvg.f3", "lounge.webp", "Lounge", "larga", 4)}
        ${foto("mvg.f4", "gourmet.webp", "Espaço gourmet", "", 5)}
        ${foto("mvg.f5", "flutuacao.webp", "Flutuação", "", 6)}
      </div>
    </div>`,
  },
  {
    id: "mv-planta",
    nome: "Planta 3D",
    html: `<div class="mv-pg">${fundo("aerea.webp")}${topo("mvt", "Pavimento tipo")}
      <div class="mv-3d mv-glass pad0" data-planta3d data-a style="--d:1"></div>
      <div class="mv-linha" data-a style="--d:2">${E("mvt.s", "21 unidades por andar · 22,53 a 37,78 m² · clique numa unidade para enquadrar", "mv-sub c")}</div>
    </div>`,
  },
  {
    id: "mv-condicao",
    nome: "Condição",
    html: `<div class="mv-pg">${fundo("fachada.webp")}${topo("mvq", "Para começar")}
      <div class="mv-centro mv-glass" data-a style="--d:1">
        ${E("mvq.t", "{nome}, o seu Mova começa com", "mv-sub c", 1)}
        <div class="mv-preco">
          <div data-a style="--d:2">${E("mvq.v1", "€ 3.950", "mv-n xl")}${E("mvq.l1", "de entrada", "mv-cap")}</div>
          <i data-a style="--d:3"></i>
          <div data-a style="--d:4">${E("mvq.v2", "€ 125", "mv-n xl")}${E("mvq.l2", "por mês", "mv-cap")}</div>
        </div>
        ${E("mvq.n", "Valores de partida. Tabela completa com a equipe comercial da Lavie.", "mv-cap c", 5)}
      </div>
    </div>`,
  },
  {
    id: "mv-fim",
    nome: "Próximo passo",
    html: `<div class="mv-cheio">${img("fachada-frente.webp", "mv-bg", "Mova")}<div class="mv-veu fim"></div>
      <div class="mv-capa-tx">
        <div data-a style="--d:0">${LOGO("md claro")}</div>
        ${E("mvz.t", "{nome}, qual unidade\nvai ser a sua?", "mv-h1 claro xl", 1)}
      </div>
      <footer class="mv-foot claro" data-a style="--d:2">${LAVIE_LOGO}${E("mvz.c", "(83) 99366-8805 · lavieconstrucoes.com.br", "mv-cap")}</footer>
    </div>`,
  },
];
