/**
 * Passagem suave entre os temas.
 *
 * As cores da plataforma são variáveis no <html>. Registradas como cor (CSS.registerProperty),
 * elas próprias podem ser animadas: tudo que as usa muda junto, sem fotografar a tela, e o vidro
 * continua desfocando. As imagens de fundo se fundem por --tema-claro (0 a 1, em globals.css) e o
 * orbe do Gideon funde os próprios desenhos no mesmo tempo (TROCA_DE_TEMA_S, em OrbeCristal).
 *
 * View Transitions foi testado e descartado: no WebKit o vidro perde o desfoque durante a passagem
 * e o orbe pisca no fim.
 */
type Tema = "dark" | "light";
export const TROCA_DE_TEMA_MS = 700;
export const FUNDO_DO_TEMA: Record<Tema, string> = { dark: "/bg-genesy-dark.png", light: "/bg-genesy-light.png" };

const prontos = new Map<string, Promise<void>>();
/** Baixa e decodifica a imagem de fundo do tema, para a troca não engasgar nela. */
export function prepararFundo(tema: Tema): Promise<void> {
  const url = FUNDO_DO_TEMA[tema];
  let pronto = prontos.get(url);
  if (!pronto) {
    const img = new Image();
    img.src = url;
    pronto = img.decode().catch(() => { prontos.delete(url); });
    prontos.set(url, pronto);
  }
  return pronto;
}

const DA_RAIZ = /(^|,)\s*(:root|html|\.dark|\.light)\s*(?=,|$)/;
const DO_DOCK = /\.dk-cores\s*$/;
// Com var() ou env() o navegador aceita qualquer coisa como cor (o Safari aceitou a medida que posiciona
// o dock, e registrá-la tirava o dock da tela): só vale cor escrita por extenso.
const ehCor = (v: string) => /^(#[0-9a-f]{3,8}|(rgba?|hsla?)\([^()]*\)|transparent|white|black)$/i.test(v) && CSS.supports("color", v);
let preparado = false;

/** Registra as variáveis de cor do tema e cria a regra que as anima. Só na primeira vez. */
export function prepararCores() {
  if (preparado || typeof CSS === "undefined" || !CSS.registerProperty) return;
  preparado = true;
  const raiz = new Set<string>(), dock = new Set<string>(), valores = new Map<string, string[]>();
  const varrer = (regras: CSSRuleList) => {
    for (const regra of Array.from(regras)) {
      if (regra instanceof CSSStyleRule) {
        for (const nome of Array.from(regra.style)) {
          if (!nome.startsWith("--") || nome.startsWith("--tw-")) continue;
          valores.set(nome, [...(valores.get(nome) ?? []), regra.style.getPropertyValue(nome).trim()]);
          if (DA_RAIZ.test(regra.selectorText)) raiz.add(nome);
          else if (DO_DOCK.test(regra.selectorText)) dock.add(nome);
        }
      }
      const dentro = (regra as CSSGroupingRule).cssRules;
      if (dentro) varrer(dentro);
    }
  };
  for (const folha of Array.from(document.styleSheets)) {
    try { varrer(folha.cssRules); } catch { /* folha de outro domínio */ }
  }
  // Só entra o que é cor em todos os lugares onde é declarado: um degradê registrado como cor sumiria.
  const registrar = (nomes: Set<string>) => Array.from(nomes).filter(nome => {
    const v = valores.get(nome) ?? [];
    if (!v.length || !v.every(x => ehCor(x))) return false;
    try { CSS.registerProperty({ name: nome, syntax: "<color>", inherits: true, initialValue: "transparent" }); return true; } catch { return false; }
  });
  const passagem = (nomes: string[]) => nomes.map(n => `${n} ${TROCA_DE_TEMA_MS}ms ease-in-out`).join(",");
  const estilo = document.createElement("style");
  estilo.textContent = [
    // As transições de cada elemento correriam atrás da cor em movimento: ficam desligadas na passagem.
    ".troca-tema *,.troca-tema *::before,.troca-tema *::after{transition:none!important}",
    `html.troca-tema{transition:${passagem(["--tema-claro", ...registrar(raiz)])}}`,
    `.troca-tema body{transition:background-color ${TROCA_DE_TEMA_MS}ms ease-in-out!important}`,
    `.troca-tema .dk-cores{transition:${passagem(registrar(dock)) || "none"}!important}`,
  ].join("\n");
  document.head.append(estilo);
}

let fim = 0;
let vez = 0;

/** Aplica o tema com passagem; troca direta quando a pessoa prefere menos movimento. */
export async function trocarTemaComPassagem(tema: Tema, aplicar: () => void) {
  const minhaVez = ++vez;
  if (document.hidden || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return aplicar();
  await Promise.race([prepararFundo(tema), new Promise(r => setTimeout(r, 200))]);
  if (minhaVez !== vez) return;
  prepararCores();
  const raiz = document.documentElement;
  raiz.classList.add("troca-tema");
  void getComputedStyle(raiz).color; // fixa o ponto de partida antes de mudar
  aplicar();
  window.clearTimeout(fim);
  fim = window.setTimeout(() => raiz.classList.remove("troca-tema"), TROCA_DE_TEMA_MS + 80);
}
