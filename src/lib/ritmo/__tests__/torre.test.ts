import { describe, expect, it } from "vitest";
import type { Pauta, PostInstagram } from "../regras";
import { anoDaTorre, domingoEmRisco, resumoDoAno, semanaDoAno, trofeus } from "../torre";

const p = (x: Partial<Pauta>): Pauta => ({ id: "a", tipo: "reel", titulo: "t", aberturas: [], abertura: 0, roteiro: "", porque: null, observacao: null, fontes: [], segundos: 40, publicar_em: null, status: "pronta", gravada_em: null, publicada_em: null, ig_media_id: null, ig_permalink: null, ig_ignorar: [], ...x });
const post = (id: string, dia: string, tipo: "reel" | "carrossel" = "reel"): PostInstagram => ({ id, tipo, publicado_em: `${dia}T20:00:00-03:00`, permalink: null });

describe("semana do ano", () => {
  it("antes, durante e depois de 2027", () => {
    expect(semanaDoAno(new Date("2026-12-26T12:00:00-03:00"))).toBe(0);
    expect(semanaDoAno(new Date("2027-01-04T00:00:00-03:00"))).toBe(1);
    expect(semanaDoAno(new Date("2027-01-10T23:59:00-03:00"))).toBe(1);
    expect(semanaDoAno(new Date("2027-01-11T00:00:00-03:00"))).toBe(2);
    expect(semanaDoAno(new Date("2028-01-05T12:00:00-03:00"))).toBe(53);
  });
});

describe("ano da torre", () => {
  const agora = new Date("2027-01-20T12:00:00-03:00"); // semana 3
  it("fecha semanas com meta, acima e perdida", () => {
    const pautas = [
      p({ tipo: "stories", status: "publicada", publicada_em: "2027-01-04T10:00:00-03:00" }),
      p({ id: "b", tipo: "stories", status: "publicada", publicada_em: "2027-01-06T10:00:00-03:00" }),
      p({ id: "c", tipo: "stories", status: "publicada", publicada_em: "2027-01-09T10:00:00-03:00" }),
    ];
    const posts = [post("1", "2027-01-05"), post("2", "2027-01-08"), post("3", "2027-01-07", "carrossel"),
      post("4", "2027-01-12"), post("5", "2027-01-13")];
    const { semanas, n } = anoDaTorre(agora, pautas, posts);
    expect(n).toBe(3);
    expect(semanas[0].s).toBe(5); // meta batida
    expect(semanas[1].s).toBe(7); // 2 reels, sem carrossel nem stories
    expect(semanas[1].p).toEqual([2, 0, 0]);
  });
  it("semana acima da meta ganha terraço", () => {
    const pautas = [0, 1, 2].map((i) => p({ id: `s${i}`, tipo: "stories", status: "publicada", publicada_em: `2027-01-0${4 + i}T10:00:00-03:00` }));
    const posts = [post("1", "2027-01-05"), post("2", "2027-01-08"), post("6", "2027-01-09"), post("3", "2027-01-07", "carrossel")];
    expect(anoDaTorre(new Date("2027-01-12T12:00:00-03:00"), pautas, posts).semanas[0].s).toBe(6);
  });
  it("semana em curso mostra peça a peça e acha a vaga", () => {
    const pautas = [p({ status: "gravada", publicar_em: "2027-01-19T20:00:00-03:00" }), p({ id: "x", tipo: "carrossel", status: "pronta", publicar_em: "2027-01-21T12:00:00-03:00" })];
    const posts = [post("1", "2027-01-19")];
    const { semanas, vaga } = anoDaTorre(agora, pautas, posts);
    expect(semanas[2].x).toEqual([4, 3, 2, 0, 0, 0]);
    expect(vaga).toBeNull(); // a próxima peça está gravada: é só publicar, a sala some
  });
  it("antes do ano, a vaga é a primeira peça do 1º andar", () => {
    const { n, vaga } = anoDaTorre(new Date("2026-12-26T12:00:00-03:00"), [], []);
    expect(n).toBe(0);
    expect(vaga).toEqual({ w: 1, k: 0 });
  });
});

describe("resumo e troféus", () => {
  const fecha = (w: number, s: number, p1: [number, number, number]): ReturnType<typeof anoDaTorre>["semanas"][0] => ({ w, s, x: Array(6).fill(s), p: p1 });
  it("sequência começa nas 3 semanas de 2026 e zera na perdida", () => {
    const semanas = [fecha(1, 5, [2, 1, 3]), fecha(2, 7, [1, 0, 0]), fecha(3, 5, [2, 1, 3]), fecha(4, 6, [3, 1, 3])];
    const r = resumoDoAno(semanas, 5);
    expect(r.seq).toBe(2);
    expect(r.rec).toBe(4);
    expect(r.pr).toBe(3);
    expect(r.posts).toBe(2 + 1 + 1 + 2 + 1 + 3 + 1);
  });
  it("volta por cima e terraço saem das semanas; gaveta e ímã dos sinais", () => {
    const semanas = [fecha(1, 5, [2, 1, 3]), fecha(2, 7, [1, 0, 0]), fecha(3, 6, [3, 1, 3])];
    const T = trofeus(semanas, 4, { reelsProntos: 4, maiorCurtidas: 60, leadsInstagram: 7, vendasInstagram: 0 });
    const por = (id: string) => T.find((t) => t.id === id)!;
    expect(por("volta").ok).toBe(true);
    expect(por("alem").ok).toBe(true);
    expect(por("gaveta").ok).toBe(true);
    expect(por("campeao").ok).toBe(true);
    expect(por("ima").ok).toBe(false);
    expect(por("ima").s).toBe("7 de 10");
    expect(por("chave").ok).toBe(true);
    expect(T).toHaveLength(12);
  });
});

describe("domingo em risco", () => {
  it("só no domingo com peça faltando", () => {
    const falta = { reel: 1, carrossel: 1, stories: 3 };
    expect(domingoEmRisco(new Date("2027-01-10T18:00:00-03:00"), falta, 1)).toBe(true);
    expect(domingoEmRisco(new Date("2027-01-10T18:00:00-03:00"), { reel: 2, carrossel: 1, stories: 3 }, 1)).toBe(false);
    expect(domingoEmRisco(new Date("2027-01-09T18:00:00-03:00"), falta, 1)).toBe(false);
  });
});
