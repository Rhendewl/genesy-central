import { describe, expect, it } from "vitest";
import { lerPosts, notas, type PostLido } from "../leitura";

const agora = new Date("2026-12-28T15:00:00Z");
const post = (i: number, tipo: PostLido["tipo"], alcance: number, extra: Partial<PostLido> = {}): PostLido => ({
  id: `p${i}`, t: new Date(agora.getTime() - i * 3 * 86_400_000).toISOString(), tipo, alcance, views: alcance * 2, curtidas: 10, comentarios: 4, salvos: 1, envios: 1, assistido: tipo === "reel" ? 10 : 0, legenda: `post ${i}`, link: null, ...extra,
});

describe("leitura dos posts", () => {
  const posts = [
    ...Array.from({ length: 10 }, (_, i) => post(i, "reel", 300 + i * 10, { legenda: i % 2 ? "Você concorda?" : "Afirmação", t: new Date(agora.getTime() - i * 4 * 86_400_000 + (i % 2 ? 0 : 1) * 3_600_000 * 10).toISOString() })),
    ...Array.from({ length: 8 }, (_, i) => post(20 + i, "carrossel", 150 + i * 5)),
    post(40, "reel", 1200, { comentarios: 29, envios: 12, legenda: "A profissão cresceu muito?", t: new Date(agora.getTime() - 5 * 86_400_000).toISOString() }),
  ];
  it("dá nota maior ao post que explodiu", () => {
    const n = notas(posts);
    expect(n.get("p40")!).toBeGreaterThan(n.get("p1")!);
  });
  it("monta achados e melhores sem quebrar", () => {
    const l = lerPosts(posts, { contatos: 4, vendas: 0 }, agora);
    expect(l.melhores[0].id).toBe("p40");
    expect(l.achados.some((a) => a.id === "formato")).toBe(true);
    expect(l.achados.find((a) => a.id === "leads")?.tom).toBe("mal");
  });
  it("com poucos posts não inventa leitura", () => {
    expect(lerPosts(posts.slice(0, 3), null, agora).achados).toHaveLength(0);
  });
});
