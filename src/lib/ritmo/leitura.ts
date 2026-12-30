// ────────────────────────────────────────────────────────────────────────────
// Leitura dos posts: nota de cada post contra a mediana do próprio perfil e os achados que
// viram ação (aba Números) e referência para o agente das pautas (ritmo_sinais).
// Sem banco aqui: entra a lista de posts, sai a leitura. Testável.
// ────────────────────────────────────────────────────────────────────────────

export type Formato = "reel" | "carrossel" | "foto";
export interface PostLido {
  id: string; t: string; tipo: Formato;
  alcance: number; views: number; curtidas: number; comentarios: number; salvos: number; envios: number; assistido: number;
  legenda: string | null; link: string | null;
  ficha?: Ficha | null;
}
export interface Ficha {
  resumo?: string; cenario?: string; roupa?: string; enquadramento?: string; presenca_inicio?: string;
  texto_na_tela?: string; gancho?: string; fala_inicio?: string; ritmo?: string; fechamento?: string; repetir?: string; evitar?: string;
}
export type Tom = "ok" | "mal" | "neu" | "az";
export type Acao = { rotulo: string; tipo: "horario"; hora: number } | { rotulo: string; tipo: "pedido"; texto: string; media_id?: string } | { rotulo: string; tipo: "ir"; para: string };
export interface Barra { rotulo: string; n: number; valor: number; cor?: "reel" | "carrossel" | "foto" | "tom" | "apagado" }
export interface Achado { id: string; tom: Tom; rotulo: string; tag: string; titulo: string; texto: string; barras?: Barra[]; acao?: Acao }
export interface Passo { titulo: string; detalhe: string; acao?: Acao }
export interface Melhor { id: string; tipo: Formato; legenda: string; link: string | null; nota: number; selos: string[]; porque: string; acao: Acao }
export interface Leitura {
  base: { posts: number; desde: string };
  semana: { tom: Tom; tag: string; titulo: string; texto: string; agora: number | null; antes: number | null; passos: Passo[] } | null;
  achados: Achado[];
  melhores: Melhor[];
  piores: Melhor[];
}

const DIA = 86_400_000;
export const mediana = (x: number[]) => { const s = [...x].sort((a, b) => a - b); if (!s.length) return 0; const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const fmt = (n: number) => Math.round(n).toLocaleString("pt-BR");
const vezes = (n: number) => `${n.toFixed(1).replace(".", ",")}×`;
const pct = (a: number, b: number) => Math.round((a / Math.max(1, b) - 1) * 100);
const horaLocal = (iso: string) => Number(new Date(iso).toLocaleString("en-US", { timeZone: "America/Fortaleza", hour: "numeric", hour12: false })) % 24;
const curta = (t: string | null, n = 90) => (t ?? "").replace(/\s+/g, " ").replace(/#\S+/g, "").trim().slice(0, n) || "(sem legenda)";
const temPergunta = (t: string | null) => /\?/.test(t ?? "");

/** Nota do post: alcance, comentários e salvos+envios contra a mediana do mesmo formato (ou do perfil, se o formato tem poucos posts). */
export function notas(posts: PostLido[]): Map<string, number> {
  const ref = (lista: PostLido[]) => ({ r: Math.max(1, mediana(lista.map((p) => p.alcance))), c: Math.max(1, mediana(lista.map((p) => p.comentarios))), v: Math.max(1, mediana(lista.map((p) => p.salvos + p.envios))) });
  const geral = ref(posts), por: Partial<Record<Formato, ReturnType<typeof ref>>> = {};
  for (const f of ["reel", "carrossel", "foto"] as Formato[]) { const l = posts.filter((p) => p.tipo === f); if (l.length >= 5) por[f] = ref(l); }
  return new Map(posts.map((p) => { const m = por[p.tipo] ?? geral; return [p.id, Math.round((0.45 * p.alcance / m.r + 0.3 * p.comentarios / m.c + 0.25 * (p.salvos + p.envios) / m.v) * 100) / 100]; }));
}

function selos(p: PostLido, medAlc: number) {
  const s: string[] = [`${fmt(p.alcance)} contas${p.alcance >= medAlc * 1.5 ? ` · ${vezes(p.alcance / Math.max(1, medAlc))} a mediana` : ""}`];
  if (p.comentarios >= 8) s.push(`${p.comentarios} comentários`);
  if (p.salvos + p.envios >= 6) s.push(`${p.salvos + p.envios} salvos e envios`);
  if (p.tipo === "reel" && p.assistido >= 15) s.push(`${Math.round(p.assistido)} s assistidos em média`);
  return s;
}
function porque(p: PostLido, lista: PostLido[]) {
  if (p.ficha?.resumo) return p.ficha.resumo;
  const max = (k: (x: PostLido) => number) => lista.every((x) => k(x) <= k(p));
  if (max((x) => x.envios)) return "o post mais enviado no direct do período";
  if (max((x) => x.comentarios)) return "o post com mais conversa nos comentários";
  if (max((x) => x.alcance)) return "o maior alcance do período";
  if (p.tipo === "reel" && max((x) => x.assistido)) return "o reel que mais prendeu (tempo assistido)";
  if (temPergunta(p.legenda)) return "legenda que fecha com pergunta e puxou conversa";
  return "acima da sua mediana em alcance e interação";
}

/** Os achados dos últimos 84 dias, prontos para virar card e ação. */
export function lerPosts(todos: PostLido[], leads: { contatos: number; vendas: number } | null, agora = new Date()): Leitura {
  const desde = new Date(agora.getTime() - 84 * DIA);
  const posts = todos.filter((p) => new Date(p.t) >= desde);
  const vazia: Leitura = { base: { posts: posts.length, desde: desde.toISOString() }, semana: null, achados: [], melhores: [], piores: [] };
  if (posts.length < 6) return vazia;
  const nota = notas(posts), medAlc = mediana(posts.map((p) => p.alcance));
  const achados: Achado[] = [], passos: Passo[] = [];

  // Formato
  const R = posts.filter((p) => p.tipo === "reel"), C = posts.filter((p) => p.tipo === "carrossel"), F = posts.filter((p) => p.tipo === "foto");
  const mR = mediana(R.map((p) => p.alcance)), mC = mediana(C.map((p) => p.alcance)), mF = mediana(F.map((p) => p.alcance));
  if (R.length >= 3 && C.length >= 3) {
    const reelGanha = mR >= mC, razao = reelGanha ? mR / Math.max(1, mC) : mC / Math.max(1, mR);
    achados.push({
      id: "formato", tom: "az", rotulo: "Formato", tag: reelGanha ? "Mantém" : "Atenção",
      titulo: razao >= 1.15 ? `${reelGanha ? "Reel" : "Carrossel"} alcança ${vezes(razao)} ${reelGanha ? "o carrossel" : "o reel"}` : "Reel e carrossel alcançam parecido",
      texto: `Mediana de ${fmt(mR)} contas no reel e ${fmt(mC)} no carrossel; comentários: ${fmt(mediana(R.map((p) => p.comentarios)))} contra ${fmt(mediana(C.map((p) => p.comentarios)))}. ${reelGanha ? "O reel puxa alcance; o carrossel se paga em salvos e envios. Misture os dois nos 3 posts da semana." : "Vale testar trocar um reel por carrossel por algumas semanas."}`,
      barras: [
        { rotulo: `Reel · ${R.length}`, n: R.length, valor: mR, cor: "reel" },
        { rotulo: `Carrossel · ${C.length}`, n: C.length, valor: mC, cor: "carrossel" },
        ...(F.length >= 2 ? [{ rotulo: `Foto · ${F.length}`, n: F.length, valor: mF, cor: "foto" as const }] : []),
      ],
    });
    if (reelGanha) passos.push({ titulo: "Os 2 reels da semana são a prioridade", detalhe: `Reel alcança ${vezes(razao)} o carrossel (${fmt(mR)} contra ${fmt(mC)})`, acao: { rotulo: "Ver pautas", tipo: "ir", para: "pautas" } });
  }

  // Pergunta na legenda
  const comP = posts.filter((p) => temPergunta(p.legenda)), semP = posts.filter((p) => !temPergunta(p.legenda));
  if (comP.length >= 4 && semP.length >= 4) {
    const a = mediana(comP.map((p) => p.alcance)), b = mediana(semP.map((p) => p.alcance)), d = pct(a, b);
    if (Math.abs(d) >= 12) {
      const melhorP = [...comP].sort((x, y) => y.comentarios - x.comentarios)[0];
      achados.push({
        id: "pergunta", tom: d > 0 ? "ok" : "neu", rotulo: "Legenda", tag: `${d > 0 ? "+" : ""}${d}%`,
        titulo: d > 0 ? "Pergunta no fim da legenda faz o post andar" : "Pergunta na legenda não está ajudando",
        texto: d > 0 ? `"${curta(melhorP.legenda, 80)}" teve ${melhorP.comentarios} comentários. As próximas pautas já vêm com a pergunta de fechamento.` : "Os posts sem pergunta estão alcançando mais. Teste fechar com uma afirmação forte.",
        barras: [{ rotulo: `Com pergunta · ${comP.length}`, n: comP.length, valor: a, cor: "tom" }, { rotulo: `Sem · ${semP.length}`, n: semP.length, valor: b, cor: "apagado" }],
        acao: d > 0 ? { rotulo: "Pedir pautas com pergunta", tipo: "pedido", texto: "Toda pauta fecha com uma pergunta fácil de responder nos comentários." } : undefined,
      });
      if (d > 0) passos.push({ titulo: "Fechar a legenda com uma pergunta", detalhe: `Alcança ${d}% mais (${fmt(a)} contra ${fmt(b)})` });
    }
  }

  // Horário
  const faixas = [
    { nome: "Manhã", hora: 8, l: posts.filter((p) => horaLocal(p.t) < 12) },
    { nome: "Tarde", hora: 12, l: posts.filter((p) => { const h = horaLocal(p.t); return h >= 12 && h < 18; }) },
    { nome: "18h–21h", hora: 19, l: posts.filter((p) => horaLocal(p.t) >= 18) },
  ].filter((f) => f.l.length >= 3).map((f) => ({ ...f, m: mediana(f.l.map((p) => p.alcance)) })).sort((a, b) => b.m - a.m);
  if (faixas.length >= 2 && faixas[0].m >= faixas[faixas.length - 1].m * 1.15) {
    const melhor = faixas[0], pior = faixas[faixas.length - 1];
    achados.push({
      id: "horario", tom: "neu", rotulo: "Horário", tag: "Ajuste",
      titulo: `${melhor.nome === "18h–21h" ? "À noite" : melhor.nome === "Manhã" ? "De manhã" : "À tarde"} você alcança ${pct(melhor.m, pior.m)}% mais que ${pior.nome === "18h–21h" ? "à noite" : pior.nome === "Manhã" ? "de manhã" : "à tarde"}`,
      texto: "Mediana de alcance por faixa de horário de publicação (hora de Fortaleza).",
      barras: faixas.map((f, i) => ({ rotulo: `${f.nome} · ${f.l.length}`, n: f.l.length, valor: f.m, cor: i === 0 ? "tom" as const : "apagado" as const })),
      acao: { rotulo: `Postar sempre às ${melhor.hora}h`, tipo: "horario", hora: melhor.hora },
    });
    passos.push({ titulo: `Publicar às ${melhor.hora}h`, detalhe: `${melhor.nome}: mediana ${fmt(melhor.m)}; ${pior.nome.toLowerCase()}: ${fmt(pior.m)}`, acao: { rotulo: `Marcar ${melhor.hora}h`, tipo: "horario", hora: melhor.hora } });
  }

  // Leads
  if (leads) {
    const poucos = leads.contatos < 10;
    achados.push({
      id: "leads", tom: poucos ? "mal" : "ok", rotulo: "Leads", tag: poucos ? "Pouco" : "Bom",
      titulo: `${leads.contatos} ${leads.contatos === 1 ? "contato veio" : "contatos vieram"} do Instagram em 84 dias`,
      texto: poucos ? "O conteúdo gera conversa nos comentários, mas quase nada vira contato comercial." : `${leads.vendas} ${leads.vendas === 1 ? "virou venda" : "viraram venda"}.`,
      acao: poucos ? { rotulo: "1 pauta por semana com convite pro direct", tipo: "pedido", texto: "Pelo menos 1 pauta por semana fecha com um convite claro pra conversar no direct (palavra-chave), ligado ao serviço da Genesy." } : undefined,
    });
  }

  // Semana (tendência das últimas 4 semanas)
  const ult = posts.filter((p) => new Date(p.t) >= new Date(agora.getTime() - 28 * DIA)), ant = posts.filter((p) => { const d = new Date(p.t); return d < new Date(agora.getTime() - 28 * DIA) && d >= new Date(agora.getTime() - 56 * DIA); });
  let semana: Leitura["semana"] = null;
  if (ult.length >= 3 && ant.length >= 3) {
    const a = mediana(ult.map((p) => p.alcance)), b = mediana(ant.map((p) => p.alcance)), d = pct(a, b);
    const cUlt = ult.filter((p) => p.tipo === "carrossel");
    const detalhe = d <= -15 && cUlt.length >= 2 ? ` Os ${cUlt.length} carrosséis do período ficaram entre ${fmt(Math.min(...cUlt.map((p) => p.alcance)))} e ${fmt(Math.max(...cUlt.map((p) => p.alcance)))} contas.` : "";
    semana = {
      tom: d <= -15 ? "mal" : d >= 15 ? "ok" : "neu", tag: d <= -15 ? "Atenção" : d >= 15 ? "Subindo" : "Estável",
      titulo: d <= -15 ? `Seu alcance caiu ${-d}% nas últimas 4 semanas` : d >= 15 ? `Seu alcance subiu ${d}% nas últimas 4 semanas` : "Seu alcance está estável",
      texto: `Mediana de ${fmt(a)} contas por post nas últimas 4 semanas, contra ${fmt(b)} nas 4 semanas antes. Foram ${ult.length} posts.${detalhe}`,
      agora: a, antes: b, passos: passos.slice(0, 3),
    };
  }

  const ordenados = [...posts].sort((a, b) => (nota.get(b.id) ?? 0) - (nota.get(a.id) ?? 0));
  const comoMelhor = (p: PostLido): Melhor => ({ id: p.id, tipo: p.tipo, legenda: curta(p.legenda, 110), link: p.link, nota: nota.get(p.id) ?? 0, selos: selos(p, medAlc), porque: porque(p, posts), acao: { rotulo: "Fazer outro assim", tipo: "pedido", texto: `Fazer outro no estilo do post "${curta(p.legenda, 70)}"`, media_id: p.id } });
  return { base: { posts: posts.length, desde: desde.toISOString() }, semana, achados, melhores: ordenados.slice(0, 5).map(comoMelhor), piores: ordenados.slice(-5).reverse().map(comoMelhor) };
}
