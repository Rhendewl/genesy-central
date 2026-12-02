import { describe, expect, it } from "vitest";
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
  const p = (id: string, tipo: IgPost["tipo"], curtidas: number, data: string, imagem = `https://cdn/${id}.jpg`): IgPost => ({
    id, tipo, imagem, curtidas, comentarios: 0, data,
  });
  const posts = [
    p("a", "IMAGE", 10, "2026-11-01"),
    p("b", "VIDEO", 900, "2026-11-02"),
    p("c", "CAROUSEL_ALBUM", 50, "2026-11-03"),
    p("d", "IMAGE", 30, "2026-11-04"),
    p("e", "IMAGE", 5, "2026-11-05", null as unknown as string),
  ];
  it("capa prioriza fotos com mais interação e deixa vídeo por último", () => {
    expect(escolherFotos(posts).capa.map((x) => x.id)).toEqual(["c", "d", "a"]);
  });
  it("vídeo completa a capa quando faltam fotos", () => {
    expect(escolherFotos([posts[0], posts[1]]).capa.map((x) => x.id)).toEqual(["a", "b"]);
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
  it("aceita até 3 fotos de capa", () => {
    const e = normalizarEdicoes({ midias: { capa: ["https://1", "https://2", "https://3", "https://4"] } });
    expect(e.midias.capa).toHaveLength(3);
  });
});
