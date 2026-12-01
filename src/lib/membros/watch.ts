// Medição de quanto do vídeo foi realmente assistido.
// Conta só os segundos percorridos em reprodução normal: pular para o fim
// (seek) não conta, e rever o mesmo trecho não soma duas vezes.

export const LIMITE_CONCLUSAO = 0.9;
/** Maior salto entre duas amostras ainda considerado reprodução contínua (s). */
const SALTO_MAXIMO = 2.5;

export interface EstadoAssistido {
  segundos: Set<number>;
  ultimo: number | null;
}

export function novoEstado(segundos: Iterable<number> = []): EstadoAssistido {
  return { segundos: new Set(segundos), ultimo: null };
}

/** Registra a posição atual do player. Retorna true se algum segundo novo foi contado. */
export function registrarAmostra(estado: EstadoAssistido, tempo: number): boolean {
  if (!Number.isFinite(tempo) || tempo < 0) return false;
  const anterior = estado.ultimo;
  estado.ultimo = tempo;
  if (anterior === null) return false;
  const delta = tempo - anterior;
  if (delta <= 0 || delta > SALTO_MAXIMO) return false;
  let mudou = false;
  for (let s = Math.floor(anterior); s < Math.ceil(tempo); s++) {
    if (!estado.segundos.has(s)) {
      estado.segundos.add(s);
      mudou = true;
    }
  }
  return mudou;
}

/** Fração assistida (0 a 1), considerando só os segundos dentro da duração. */
export function fracaoAssistida(segundos: Set<number>, duracao: number | null | undefined): number {
  if (!duracao || duracao <= 0) return 0;
  const limite = Math.floor(duracao);
  let total = 0;
  segundos.forEach((s) => {
    if (s < limite) total += 1;
  });
  return Math.min(1, total / Math.max(1, limite));
}

/** Serializa como intervalos "0-120,300-410" para caber no localStorage. */
export function serializarSegundos(segundos: Set<number>): string {
  const ordenados = Array.from(segundos).sort((a, b) => a - b);
  const partes: string[] = [];
  let inicio: number | null = null;
  let anterior = -2;
  for (const s of ordenados) {
    if (inicio === null) inicio = s;
    else if (s !== anterior + 1) {
      partes.push(`${inicio}-${anterior}`);
      inicio = s;
    }
    anterior = s;
  }
  if (inicio !== null) partes.push(`${inicio}-${anterior}`);
  return partes.join(",");
}

export function lerSegundos(raw: string | null | undefined): Set<number> {
  const resultado = new Set<number>();
  if (!raw) return resultado;
  for (const parte of raw.split(",")) {
    const [a, b] = parte.split("-").map((n) => Number.parseInt(n, 10));
    if (!Number.isFinite(a) || !Number.isFinite(b) || b < a || b - a > 200_000) continue;
    for (let s = a; s <= b; s++) resultado.add(s);
  }
  return resultado;
}
