import { describe, expect, it } from "vitest";
import { fotosEspiral, posicoesEspiral } from "../espiral";
import { escolherFotos, lerPerfilInstagram, normalizarPost, type IgPost } from "../instagram";
import { normalizarDados, normalizarEdicoes, tokens, diagnosticar, DIAG_VAZIO, PREMISSAS_PADRAO } from "../calc";

describe("lerPerfilInstagram", () => {
  it("aceita @, nome e link", () => {
    expect(lerPerfilInstagram("@Exalt.Imoveis")).toBe("exalt.imoveis");
    expect(lerPerfilInstagram("https://www.instagram.com/exalt_imoveis/?hl=pt")).toBe("exalt_imoveis");
    expect(lerPerfilInstagram("instagram.com/genesy")).toBe("genesy");
  });
  it("recusa link de post e texto inválido", () => {
    expect(lerPerfilInstagram("https://instagram.com/p/abc123")).toBeNull();
    expect(lerPerfilInstagram("nome com espaço")).toBeNull();
    expect(lerPerfilInstagram("")).toBeNull();
  });
});

describe("escolherFotos", () => {
  const p = (id: string, tipo: IgPost["tipo"], curtidas: number, data: string, imagem = `https://cdn/${id}.jpg`, legenda = ""): IgPost => ({
    id, tipo, imagem, curtidas, comentarios: 0, data, legenda,
  });
  const posts = [
    p("a", "IMAGE", 10, "2026-11-01"),
    p("b", "VIDEO", 900, "2026-11-02"),
    p("c", "CAROUSEL_ALBUM", 50, "2026-11-03"),
    p("d", "IMAGE", 30, "2026-11-04"),
    p("e", "IMAGE", 5, "2026-11-05", null as unknown as string),
  ];
  it("capa prioriza fotos com mais interação e deixa vídeo por último", () => {
    expect(escolherFotos(posts).capa.map((x) => x.id)).toEqual(["c", "d", "a", "b"]);
  });
  it("vídeo completa a capa quando faltam fotos", () => {
    expect(escolherFotos([posts[0], posts[1]]).capa.map((x) => x.id)).toEqual(["a", "b"]);
  });
  it("põe na frente a foto profissional pela legenda", () => {
    const lista = [
      p("f1", "IMAGE", 500, "2026-10-01", undefined, "Domingo em família com meus filhos ❤️"),
      p("f2", "IMAGE", 400, "2026-10-02", undefined, "Férias na praia"),
      p("f3", "IMAGE", 300, "2026-10-03", undefined, "Aniversário da minha mãe"),
      p("pro", "IMAGE", 20, "2026-10-04", undefined, "Lançamento: apartamento de 3 quartos com suíte, decorado aberto"),
    ];
    expect(escolherFotos(lista).capa.map((x) => x.id)).toEqual(["pro", "f1", "f2", "f3"]);
  });
  it("a nota da IA decide quando existe", () => {
    const lista = [p("a", "IMAGE", 500, "2026-10-01"), p("b", "IMAGE", 400, "2026-10-02"), p("c", "IMAGE", 10, "2026-10-03")];
    const notas = new Map([["a", 1], ["b", 2], ["c", 9]]);
    expect(escolherFotos(lista, notas).capa.map((x) => x.id)).toEqual(["c", "a", "b"]);
  });
  it("sem foto profissional fica a ordem por interação", () => {
    const lista = [p("a", "IMAGE", 500, "2026-10-01"), p("b", "IMAGE", 400, "2026-10-02"), p("c", "IMAGE", 10, "2026-10-03")];
    expect(escolherFotos(lista, new Map([["a", 2], ["b", 2], ["c", 3]])).capa.map((x) => x.id)).toEqual(["a", "b", "c"]);
  });
  it("grade traz os mais recentes com imagem", () => {
    expect(escolherFotos(posts).grade.map((x) => x.id)).toEqual(["d", "c", "b", "a"]);
  });
});

describe("normalizarPost", () => {
  it("usa a capa do vídeo e a primeira imagem do carrossel", () => {
    expect(normalizarPost({ id: "1", media_type: "VIDEO", media_url: "https://v.mp4", thumbnail_url: "https://t.jpg" }).imagem).toBe("https://t.jpg");
    expect(
      normalizarPost({ id: "2", media_type: "CAROUSEL_ALBUM", children: { data: [{ media_type: "VIDEO", media_url: "https://x.mp4" }, { media_type: "IMAGE", media_url: "https://i.jpg" }] } }).imagem,
    ).toBe("https://i.jpg");
  });
});

describe("dados e mídias do Instagram", () => {
  it("guarda o perfil sem @ e usa no handle", () => {
    const d = normalizarDados({ cliente: "Exalt", instagram: "@Exalt.Imoveis", avatar: "https://x/a.jpg" });
    expect(d.instagram).toBe("exalt.imoveis");
    expect(d.avatar).toBe("https://x/a.jpg");
    expect(tokens(d, diagnosticar(DIAG_VAZIO, PREMISSAS_PADRAO)).handle).toBe("@exalt.imoveis");
  });
  it("aceita até 7 fotos de capa", () => {
    const e = normalizarEdicoes({ midias: { capa: Array.from({ length: 9 }, (_, i) => `https://${i}`) } });
    expect(e.midias.capa).toHaveLength(7);
  });
});

describe("espiral da capa", () => {
  it("repete as fotos até 7 cards", () => {
    expect(fotosEspiral(["a", "b", "c"])).toEqual(["a", "b", "c", "a", "b", "c", "a"]);
    expect(fotosEspiral([])).toEqual([]);
  });
  it("cards que trocam de ordem não se sobrepõem, mesmo com o giro do mouse", () => {
    for (const giro of [-12, 0, 12]) {
      // Dois cards a meio passo do centro, um de cada lado: o momento da troca.
      const pos = posicoesEspiral(7, 3.5, giro);
      const [a, b] = [pos[3], pos[4]];
      expect(a.z).toBe(b.z);
      const largura = 150 * Math.max(a.escala, b.escala);
      expect(Math.abs(a.x - b.x)).toBeGreaterThan(largura);
    }
  });
  it("distância vertical entre cards = largura do card", () => {
    const pos = posicoesEspiral(7, 0, 0);
    expect(Math.abs(pos[1].y - pos[0].y)).toBe(150);
  });
  it("o card do centro fica nítido e na frente; as pontas esmaecem", () => {
    const pos = posicoesEspiral(7, 3, 0);
    expect(pos[3].y).toBe(0);
    expect(pos[3].opacidade).toBe(1);
    expect(pos[3].blur).toBe(0);
    expect(Math.max(...pos.map((p) => p.z))).toBe(pos[3].z);
    expect(pos[0].opacidade).toBeLessThan(0.5);
  });
});
