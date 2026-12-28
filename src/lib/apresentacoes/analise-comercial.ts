/**
 * Alinhamento comercial a partir da Análise Comercial: lê as perguntas e as
 * respostas de uma coleta e monta os números do diagnóstico (nota da qualidade
 * dos leads, tempo até o primeiro contato, mensagem × ligação) e as falas.
 *
 * Os modelos de coleta são editáveis, então as perguntas são reconhecidas pelo
 * título e pelas opções (ex.: "Até 5 minutos", "Ligação"). O mapa sugerido
 * pode ser trocado na tela de criação.
 */
import type { ApDiag } from "./types";

export interface AcOpcao {
  id?: string;
  valor: string;
  rotulo: string;
}

export interface AcPergunta {
  id: string;
  titulo: string;
  tipo: string;
  opcoes: AcOpcao[];
  /** Nota máxima (rating). */
  max?: number;
}

export interface AcResposta {
  corretor: string;
  /** Respostas por id da pergunta. */
  respostas: Record<string, unknown>;
  em: string;
}

export interface AcColeta {
  id: string;
  nome: string;
  inicio: string;
  fim: string;
  status: string;
  perguntas: AcPergunta[];
  respostas: AcResposta[];
}

export interface AcCliente {
  id: string;
  nome: string;
  tipo: string;
  coletas: number;
  respostas: number;
  ultima: string | null;
}

/** Pergunta usada para cada número (id da pergunta ou nulo). */
export interface AcMapa {
  qualidade: string | null;
  tempo: string | null;
  contato: string | null;
}

export type FaixaTempo = "r5" | "r30" | "r2h" | "rmais";

export interface AcResumo {
  diag: Pick<ApDiag, "alCorretores" | "alQualidade" | "alR5" | "alR30" | "alR2h" | "alRmais" | "alMsg" | "alLig">;
  /** Respostas de texto, por pergunta, para escolher as falas do slide. */
  falas: { pergunta: string; textos: string[] }[];
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const CHOICE = new Set(["single_choice", "multiple_choice"]);
const NOTA = new Set(["rating", "nps_scale", "number"]);
const TEXTO = new Set(["long_text", "short_text"]);

/** "Até 5 minutos" → r5; "Até 1 hora" → r2h; "Mais de 2 horas" → rmais. Nulo quando não é um tempo. */
export function faixaTempo(rotulo: string): FaixaTempo | null {
  const t = norm(rotulo);
  if (/nao (respond|atend|consegu)|sem (resposta|retorno|contato)|nenhum/.test(t)) return null;
  if (/imediat|na hora|instant|na mesma hora/.test(t)) return "r5";
  const re = /(\d+(?:[.,]\d+)?)\s*(min|minuto|h\b|hr|hora|d\b|dia)/g;
  let m: RegExpExecArray | null;
  let minutos: number | null = null;
  while ((m = re.exec(t))) {
    const v = Number(m[1].replace(",", "."));
    const u = m[2];
    minutos = u.startsWith("min") ? v : u.startsWith("d") ? v * 1440 : v * 60;
  }
  if (minutos === null) {
    // Sem número: "no mesmo dia", "no dia seguinte", "uma hora"…
    if (/meia hora/.test(t)) minutos = 30;
    else if (/uma hora|1 hora/.test(t)) minutos = 60;
    else if (/dia|semana/.test(t)) minutos = 1440;
    else return null;
  }
  if (/mais de|acima|apos|depois|\+|superior/.test(t)) minutos += 0.01;
  if (minutos <= 5) return "r5";
  if (minutos <= 30) return "r30";
  if (minutos <= 120) return "r2h";
  return "rmais";
}

/** "Ligação" → lig; "Mensagem no WhatsApp" → msg. Com os dois, vale o que aparece primeiro. */
export function canalContato(rotulo: string): "msg" | "lig" | null {
  const t = norm(rotulo);
  const lig = t.search(/liga|telefon|chamada|\bcall\b|ligue/);
  const msg = t.search(/mensag|whats|\bzap\b|texto|sms|audio|e-?mail|direct|\bdm\b|chat/);
  if (lig < 0 && msg < 0) return null;
  if (lig < 0) return "msg";
  if (msg < 0) return "lig";
  return lig <= msg ? "lig" : "msg";
}

function pontua(p: AcPergunta, titulo: RegExp) {
  return titulo.test(norm(p.titulo)) ? 1 : 0;
}

/** Escolhe as perguntas de cada número pelo tipo, pelas opções e pelo título. */
export function sugerirMapa(perguntas: AcPergunta[]): AcMapa {
  const melhor = (lista: [AcPergunta, number][]) => lista.sort((a, b) => b[1] - a[1])[0]?.[0].id ?? null;

  const tempo = perguntas
    .filter((p) => CHOICE.has(p.tipo) && p.opcoes.filter((o) => faixaTempo(o.rotulo)).length >= 2)
    .map((p) => [p, 2 + pontua(p, /tempo|demor|atendid|respond|retorno|primeiro contato|quanto/)] as [AcPergunta, number]);

  const contato = perguntas
    .filter((p) => {
      if (!CHOICE.has(p.tipo)) return false;
      const canais = new Set(p.opcoes.map((o) => canalContato(o.rotulo)).filter(Boolean));
      return canais.has("msg") && canais.has("lig");
    })
    .map((p) => [p, 2 + pontua(p, /primeir|contato|aborda|canal|como|forma|meio/)] as [AcPergunta, number]);

  const qualidade = perguntas
    .filter((p) => NOTA.has(p.tipo))
    .map((p) => {
      const t = norm(p.titulo);
      const s = (/qualidade/.test(t) ? 3 : 0) + (/lead/.test(t) ? 2 : 0) + (/avali|nota/.test(t) ? 1 : 0) + (p.tipo === "rating" ? 1 : 0);
      return [p, s] as [AcPergunta, number];
    })
    .filter(([, s]) => s >= 3);

  return { tempo: melhor(tempo), contato: melhor(contato), qualidade: melhor(qualidade) };
}

function rotuloDe(p: AcPergunta, valor: unknown): string[] {
  const lista = Array.isArray(valor) ? valor : [valor];
  return lista
    .filter((v) => v !== null && v !== undefined && v !== "")
    .map((v) => {
      const s = String(v);
      return p.opcoes.find((o) => o.valor === s || o.id === s || o.rotulo === s)?.rotulo ?? s;
    });
}

/**
 * Um voto por corretor: a resposta mais recente dele que respondeu a pergunta.
 * A nota é a média de todas as respostas, levada para a escala de 0 a 10.
 */
export function resumirColeta(perguntas: AcPergunta[], respostas: AcResposta[], mapa: AcMapa): AcResumo {
  const corretores = new Set(respostas.map((r) => r.corretor));
  const recentes = [...respostas].sort((a, b) => b.em.localeCompare(a.em));
  const porPergunta = (id: string | null) => perguntas.find((p) => p.id === id) ?? null;

  const voto = <T extends string>(p: AcPergunta | null, mapear: (rotulo: string) => T | null): Record<T, number> | null => {
    if (!p) return null;
    const contagem = {} as Record<T, number>;
    const vistos = new Set<string>();
    for (const r of recentes) {
      if (vistos.has(r.corretor)) continue;
      const faixa = rotuloDe(p, r.respostas[p.id])
        .map(mapear)
        .find((x): x is T => !!x);
      if (!faixa) continue;
      vistos.add(r.corretor);
      contagem[faixa] = (contagem[faixa] ?? 0) + 1;
    }
    return vistos.size ? contagem : null;
  };

  const tempo = voto<FaixaTempo>(porPergunta(mapa.tempo), faixaTempo);
  const contato = voto<"msg" | "lig">(porPergunta(mapa.contato), canalContato);

  let qualidade: number | null = null;
  const pq = porPergunta(mapa.qualidade);
  if (pq) {
    const max = pq.max && pq.max > 0 ? pq.max : pq.tipo === "rating" ? 5 : 10;
    const notas = respostas
      .map((r) => Number(Array.isArray(r.respostas[pq.id]) ? NaN : r.respostas[pq.id]))
      .filter((n) => Number.isFinite(n) && n >= 0);
    if (notas.length) qualidade = Math.round(Math.min(10, (notas.reduce((s, n) => s + n, 0) / notas.length / max) * 10) * 10) / 10;
  }

  const falas = perguntas
    .filter((p) => TEXTO.has(p.tipo))
    .map((p) => {
      const textos = Array.from(
        new Set(
          respostas
            .map((r) => (typeof r.respostas[p.id] === "string" ? (r.respostas[p.id] as string).trim().replace(/\s+/g, " ") : ""))
            .filter((t) => t.length >= 3 && t.length <= 220),
        ),
      ).slice(0, 40);
      return { pergunta: p.titulo, textos };
    })
    .filter((g) => g.textos.length);

  const n = (v: number | undefined) => (tempo ? (v ?? 0) : null);
  const c = (v: number | undefined) => (contato ? (v ?? 0) : null);
  return {
    diag: {
      alCorretores: corretores.size || null,
      alQualidade: qualidade,
      alR5: n(tempo?.r5),
      alR30: n(tempo?.r30),
      alR2h: n(tempo?.r2h),
      alRmais: n(tempo?.rmais),
      alMsg: c(contato?.msg),
      alLig: c(contato?.lig),
    },
    falas,
  };
}

/** Pergunta da coleta (snapshot do modelo de coleta) no formato desta tela. */
export function lerPerguntas(raw: unknown): AcPergunta[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((q): q is Record<string, unknown> => !!q && typeof q === "object" && typeof (q as { id?: unknown }).id === "string")
    .map((q) => ({
      id: String(q.id),
      titulo: typeof q.title === "string" ? q.title : "Pergunta",
      tipo: typeof q.type === "string" ? q.type : "",
      max: typeof q.maxRating === "number" ? q.maxRating : undefined,
      opcoes: Array.isArray(q.choices)
        ? (q.choices as Record<string, unknown>[]).map((c) => ({
            id: String(c.id ?? ""),
            valor: String(c.value ?? c.label ?? ""),
            rotulo: String(c.label ?? c.value ?? ""),
          }))
        : [],
    }));
}

/** Fala entre aspas para o slide. */
export function comoFala(texto: string): string {
  const t = texto.trim().replace(/^["“”']+|["“”']+$/g, "");
  return `“${t.charAt(0).toUpperCase()}${t.slice(1)}${/[.!?…]$/.test(t) ? "" : "."}”`;
}
