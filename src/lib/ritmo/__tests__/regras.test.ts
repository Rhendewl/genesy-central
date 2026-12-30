import { describe, expect, it } from "vitest";
import { avisosDaHora, CONFIG_PADRAO, contarSemana, faltas, lerPauta, ligarPosts, mudarStatus, semanaDe, textoFalado, type Pauta, type PostInstagram } from "../regras";

const pauta = (x: Partial<Pauta>): Pauta => ({ id: "a", tipo: "reel", titulo: "Selic", aberturas: ["A Selic parou.", "Outra."], abertura: 0, roteiro: "Corpo", porque: null, observacao: null, fontes: [], segundos: 40, publicar_em: "2027-01-05T20:00:00-03:00", status: "pronta", gravada_em: null, publicada_em: null, ig_media_id: null, ig_permalink: null, ig_ignorar: [], ...x });
const zero = { reel: 0, carrossel: 0, foto: 0, stories: 0 };
const pedir = (agora: string, pautas: Pauta[], x: Partial<Parameters<typeof avisosDaHora>[0]> = {}) => avisosDaHora({ agora: new Date(agora), config: CONFIG_PADRAO, pautas, contagem: zero, enviados: new Set(), enviadosHoje: 0, ...x });
const post = (id: string, publicado_em: string, tipo: PostInstagram["tipo"] = "reel"): PostInstagram => ({ id, tipo, publicado_em, permalink: null });

describe("semana", () => {
  it("vai de segunda 0h a segunda 0h em Fortaleza", () => {
    const s = semanaDe(new Date("2027-01-10T23:30:00-03:00"));
    expect(s.inicio.toISOString()).toBe("2027-01-04T03:00:00.000Z");
    expect(s.fim.toISOString()).toBe("2027-01-11T03:00:00.000Z");
  });
  it("não conta duas vezes o post ligado à pauta e conta o post sem pauta", () => {
    const p = pauta({ status: "publicada", publicada_em: "2027-01-05T20:00:00-03:00", ig_media_id: "1" });
    expect(contarSemana(new Date("2027-01-08T12:00:00-03:00"), [p], [post("1", p.publicada_em!), post("2", "2027-01-06T12:00:00-03:00")]).reel).toBe(2);
  });
  it("stories conta dias, mas não entra na meta", () => {
    const s = (h: string) => pauta({ tipo: "stories", status: "publicada", publicada_em: h });
    expect(contarSemana(new Date("2027-01-08T12:00:00-03:00"), [s("2027-01-05T10:00:00-03:00"), s("2027-01-05T18:00:00-03:00")], []).stories).toBe(1);
    expect(faltas({ reel: 1, carrossel: 1, foto: 0, stories: 0 })).toEqual(["1 post"]);
    expect(faltas({ reel: 0, carrossel: 0, foto: 1, stories: 3 })).toEqual(["2 posts"]);
    expect(faltas({ reel: 0, carrossel: 1, foto: 2, stories: 0 })).toEqual([]);
  });
});

describe("avisos", () => {
  it("manda a pauta às 9h, com a abertura, e abre o teleprompter", () => {
    const [a] = pedir("2027-01-05T09:02:00-03:00", [pauta({})]);
    expect(a.titulo).toBe("Grave hoje: Selic");
    expect(a.corpo).toBe("“A Selic parou.” 40 segundos. Toque para gravar.");
    expect(a.url).toBe("/ritmo?pauta=a&gravar=1");
  });
  it("não repete, não fala antes da hora nem de madrugada", () => {
    expect(pedir("2027-01-05T09:02:00-03:00", [pauta({})], { enviados: new Set(["pauta:a:2027-01-05"]) })).toEqual([]);
    expect(pedir("2027-01-05T08:55:00-03:00", [pauta({})])).toEqual([]);
    expect(pedir("2027-01-05T22:00:00-03:00", [pauta({ status: "gravada", publicar_em: "2027-01-05T22:00:00-03:00" })])).toEqual([]);
  });
  it("relembra 3 horas depois, só se ainda não gravou", () => {
    expect(pedir("2027-01-05T12:01:00-03:00", [pauta({})]).map((a) => a.chave)).toEqual(["relembrar:a:2027-01-05"]);
    expect(pedir("2027-01-05T12:01:00-03:00", [pauta({ status: "gravada" })])).toEqual([]);
  });
  it("gravada avisa na hora de postar", () => {
    expect(pedir("2027-01-05T20:00:00-03:00", [pauta({ status: "gravada" })])[0].titulo).toBe("Hora de postar: Selic");
  });
  it("post cedo avisa uma hora antes, sem passar das 8h", () => {
    const p = pauta({ publicar_em: "2027-01-05T08:30:00-03:00" });
    expect(pedir("2027-01-05T08:00:00-03:00", [p])).toHaveLength(1);
  });
  it("respeita o teto do dia e o desligado", () => {
    expect(pedir("2027-01-05T09:02:00-03:00", [pauta({})], { enviadosHoje: 3 })).toEqual([]);
    expect(pedir("2027-01-05T09:02:00-03:00", [pauta({})], { config: { ...CONFIG_PADRAO, ativo: false } })).toEqual([]);
  });
  it("domingo: pautas sem data às 11h e o que falta às 18h", () => {
    const p = pauta({ publicar_em: null });
    expect(pedir("2027-01-10T11:00:00-03:00", [p])[0].titulo).toBe("1 pauta esperando data");
    expect(pedir("2027-01-10T18:00:00-03:00", [p], { contagem: { reel: 1, carrossel: 1, foto: 0, stories: 3 } })[0].titulo).toBe("Falta 1 post para fechar a semana");
    expect(pedir("2027-01-10T18:00:00-03:00", [p], { contagem: { reel: 1, carrossel: 1, foto: 1, stories: 3 } })[0].titulo).toBe("Semana fechada");
  });
});

describe("Instagram", () => {
  it("liga o post do mesmo tipo até 1 dia de distância", () => {
    expect(ligarPosts([pauta({})], [post("c", "2027-01-05T20:05:00-03:00", "carrossel"), post("r", "2027-01-05T21:00:00-03:00"), post("x", "2027-01-08T21:00:00-03:00")]).map((x) => x.post.id)).toEqual(["r"]);
  });
  it("prefere a pauta já marcada como postada e respeita o que a pessoa desfez", () => {
    const feita = pauta({ id: "b", status: "publicada", publicada_em: "2027-01-05T20:10:00-03:00" });
    expect(ligarPosts([pauta({}), feita], [post("r", "2027-01-05T20:00:00-03:00")])[0].pauta.id).toBe("b");
    expect(ligarPosts([pauta({ ig_ignorar: ["r"] })], [post("r", "2027-01-05T20:00:00-03:00")])).toEqual([]);
  });
  it("desfazer guarda o post para não ligar de novo", () => {
    expect(mudarStatus(pauta({ status: "publicada", ig_media_id: "r" }), "gravada", new Date()).ig_ignorar).toEqual(["r"]);
  });
});

describe("entrada", () => {
  it("exige título e texto, e só aceita fonte com link", () => {
    expect(() => lerPauta({ tipo: "reel", titulo: "" }, true)).toThrow();
    expect(() => lerPauta({ tipo: "reel", titulo: "x" }, true)).toThrow();
    expect(lerPauta({ fontes: [{ nome: "a", url: "javascript:1" }, { nome: "", url: "https://a.com" }] }, false).fontes).toEqual([{ nome: "https://a.com", url: "https://a.com" }]);
  });
  it("fala a abertura escolhida e o roteiro", () => expect(textoFalado(pauta({ abertura: 1 }))).toBe("Outra.\n\nCorpo"));
});
