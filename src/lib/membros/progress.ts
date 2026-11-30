import type { MembroAula, MembroCurso, MembroMaterial, MembroModulo } from "./types";

type Row = Record<string, unknown>;

const byOrder = <T extends { ordem: number }>(a: T, b: T) => a.ordem - b.ordem;

/** Monta a árvore formação → módulos → aulas → materiais, já ordenada. */
export function buildCatalogTree(
  cursos: Row[],
  modulos: Row[],
  aulas: Row[],
  materiais: Row[] = [],
): MembroCurso[] {
  const materiaisPorAula = new Map<string, MembroMaterial[]>();
  for (const material of materiais as unknown as MembroMaterial[]) {
    const list = materiaisPorAula.get(material.aula_id) ?? [];
    list.push(material);
    materiaisPorAula.set(material.aula_id, list);
  }

  const aulasPorModulo = new Map<string, MembroAula[]>();
  for (const raw of aulas as unknown as MembroAula[]) {
    const aula: MembroAula = { ...raw, materiais: (materiaisPorAula.get(raw.id) ?? []).sort(byOrder) };
    const list = aulasPorModulo.get(aula.modulo_id) ?? [];
    list.push(aula);
    aulasPorModulo.set(aula.modulo_id, list);
  }

  const modulosPorCurso = new Map<string, MembroModulo[]>();
  for (const raw of modulos as unknown as MembroModulo[]) {
    const modulo: MembroModulo = { ...raw, aulas: (aulasPorModulo.get(raw.id) ?? []).sort(byOrder) };
    const list = modulosPorCurso.get(modulo.curso_id) ?? [];
    list.push(modulo);
    modulosPorCurso.set(modulo.curso_id, list);
  }

  return (cursos as unknown as MembroCurso[])
    .map((curso) => ({ ...curso, modulos: (modulosPorCurso.get(curso.id) ?? []).sort(byOrder) }))
    .sort(byOrder);
}

export function flattenAulas(curso: MembroCurso): MembroAula[] {
  return curso.modulos.flatMap((modulo) => modulo.aulas);
}

export interface Progresso {
  total: number;
  feitas: number;
  pct: number;
}

function progressoDe(aulas: MembroAula[], concluidas: Set<string>): Progresso {
  const total = aulas.length;
  const feitas = aulas.filter((aula) => concluidas.has(aula.id)).length;
  return { total, feitas, pct: total ? Math.round((feitas / total) * 100) : 0 };
}

export function cursoProgress(curso: MembroCurso, concluidas: Set<string>): Progresso {
  return progressoDe(flattenAulas(curso), concluidas);
}

export function moduloProgress(modulo: MembroModulo, concluidas: Set<string>): Progresso {
  return progressoDe(modulo.aulas, concluidas);
}

/** Primeira aula ainda não concluída (ou a primeira, se tudo foi visto). */
export function proximaAula(aulas: MembroAula[], concluidas: Set<string>): MembroAula | null {
  return aulas.find((aula) => !concluidas.has(aula.id)) ?? aulas[0] ?? null;
}

export function localizarAula(cursos: MembroCurso[], aulaId: string) {
  for (const curso of cursos) {
    for (const modulo of curso.modulos) {
      const aula = modulo.aulas.find((item) => item.id === aulaId);
      if (aula) return { curso, modulo, aula };
    }
  }
  return null;
}

const TZ = "America/Fortaleza";

function diaLocal(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

/**
 * Dias da semana atual (segunda a domingo, horário de Fortaleza) em que o
 * aluno concluiu pelo menos uma aula.
 */
export function semanaAtiva(datasConclusao: string[], agora: Date = new Date()): boolean[] {
  const hoje = diaLocal(agora);
  const [y, m, d] = hoje.split("-").map(Number);
  const base = new Date(Date.UTC(y, m - 1, d));
  const diaSemana = (base.getUTCDay() + 6) % 7; // 0 = segunda
  const dias: string[] = [];
  for (let i = 0; i < 7; i++) {
    const dia = new Date(base);
    dia.setUTCDate(base.getUTCDate() - diaSemana + i);
    dias.push(dia.toISOString().slice(0, 10));
  }
  const ativos = new Set(datasConclusao.map((data) => diaLocal(new Date(data))));
  return dias.map((dia) => ativos.has(dia));
}

export function formatarDuracao(minutos: number | null | undefined): string | null {
  if (!minutos || minutos <= 0) return null;
  if (minutos < 60) return `${minutos} min`;
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m ? `${h}h ${m}min` : `${h}h`;
}

export function formatarTamanho(bytes: number | null | undefined): string | null {
  if (!bytes || bytes <= 0) return null;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}
