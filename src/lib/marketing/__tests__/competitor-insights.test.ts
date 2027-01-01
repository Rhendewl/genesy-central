import { describe, expect, it } from "vitest";
import { rankPosts, type CompetitorPost } from "../competitor-domain";
import { achadoPrincipal, assuntoDe, assuntos, followerGrowth, ganchoDe, grade, horarioDe, lerPosts, linhaDoPlacar, passa, pedeComentario } from "../competitor-insights";
import { referenciaParaPrancheta } from "../competitor-pauta";

let n = 0;
const post = (o: Partial<CompetitorPost>): CompetitorPost => ({ id: String(++n), profile_id: "a", media_type: "VIDEO", caption: null, permalink: null, published_at: "2026-12-10T22:00:00Z", like_count: 10, comments_count: 2, collected_at: "2026-12-11T00:00:00Z", ...o });
const ler = (p: CompetitorPost[]) => lerPosts(rankPosts(p), () => 1000);

describe("leitura da legenda", () => {
  it.each(["Comente “COPY” que eu te mando", "📩 Comenta IMÓVEL que eu te mando", "é só comentar “perfil”", "para receber comente: anúncio", "E aí, concorda? Me conta nos comentários.", "Querem a parte dois? Comentemmm!"])("vê o pedido de comentário em %s", (t) => expect(pedeComentario(t)).toBe(true));
  it.each(["Informações no direct", "O comentário dele viralizou", "", null])("não inventa pedido em %s", (t) => expect(pedeComentario(t)).toBe(false));
  it("acha o assunto sem contar hashtag e fica sem assunto quando não sabe", () => {
    expect(assuntoDe("O Claude fez em 30 segundos com este prompt")).toBe("IA");
    expect(assuntoDe("Você usa o CRM como agenda?")).toBe("CRM e funil");
    expect(assuntoDe("Gratidão pela família #trafegopago #leads #anuncios")).toBe("Pessoal");
    expect(assuntoDe("🚀🚀🚀")).toBeNull();
    expect(assuntoDe("Eu ia contar isso ontem")).toBeNull();
  });
  it("pula linhas só de emoji no gancho", () => expect(ganchoDe("🎁\n\nBaixe o guia")).toBe("Baixe o guia"));
  it("usa o horário da conta, não o UTC", () => expect(horarioDe("2026-12-11T01:00:00Z")).toEqual({ dia: 3, faixa: 2 }));
});

describe("achados", () => {
  it("compara comentários com comentários e exige 5 posts de cada lado", () => {
    const pede = Array.from({ length: 5 }, () => post({ caption: "Comente GUIA", comments_count: 30 })), nao = Array.from({ length: 5 }, () => post({ caption: "Bom dia", comments_count: 10 }));
    const a = achadoPrincipal(ler([...pede, ...nao]))!;
    expect(a.filtro).toEqual({ tipo: "pede" });
    expect(a.com.valor / a.sem.valor).toBeCloseTo(3);
    expect(a.titulo).toContain("3,0×");
    expect(achadoPrincipal(ler([...pede.slice(0, 4), ...nao]))).toBeNull();
  });
  it("não chama de achado o que quase não muda", () => {
    expect(achadoPrincipal(ler([...Array.from({ length: 6 }, () => post({ caption: "Comente GUIA", comments_count: 11 })), ...Array.from({ length: 6 }, () => post({ comments_count: 10 }))]))).toBeNull();
  });
  it("curtida oculta nunca vira zero: a comparação usa só comentários", () => {
    const [p] = ler(Array.from({ length: 5 }, (_, i) => post({ like_count: null, comments_count: i === 0 ? 20 : 5 })));
    expect(p.evidencia.basis).toBe("comments");
    expect(p.vezes).toBeCloseTo(20 / 8);
  });
  it("assunto pede 3 posts com base e horário soma só quem tem base", () => {
    const l = ler([...Array.from({ length: 3 }, () => post({ caption: "prompt de IA" })), ...Array.from({ length: 2 }, () => post({ caption: "CRM" })), post({ media_type: "IMAGE", caption: "prompt de IA" })]);
    expect(assuntos(l).map((a) => [a.nome, a.posts])).toEqual([["IA", 3]]);
    expect(grade(l)[2][3].posts).toBe(5);
    expect(l.filter((p) => passa(p, { tipo: "assunto", assunto: "IA" }))).toHaveLength(4);
  });
});

describe("placar e crescimento", () => {
  it("não calcula interação de quem esconde a maioria das curtidas", () => {
    const l = ler([post({ like_count: null }), post({ like_count: null }), post({})]);
    const linha = linhaDoPlacar({ id: "a", followers_count: 1000 }, l, 30);
    expect(linha.interacoes).toBeNull(); expect(linha.engajamento).toBeNull(); expect(linha.comentarios).toBe(2); expect(linha.frequencia).toBeCloseTo(0.7);
  });
  it("crescimento pede 3 dias de histórico", () => {
    expect(followerGrowth({ followers_count: 1000, collected_at: "2026-12-01T00:00:00Z" }, { followers_count: 1050, collected_at: "2026-12-31T00:00:00Z" })).toEqual({ percent: expect.closeTo(5), days: 30 });
    expect(followerGrowth({ followers_count: 1000, collected_at: "2026-12-30T00:00:00Z" }, { followers_count: 1050, collected_at: "2026-12-31T00:00:00Z" })).toBeNull();
  });
});

it("a pauta leva a referência e o guia, não o texto do concorrente pronto", () => {
  const p = referenciaParaPrancheta({ username: "perfil", caption: "Seu CRM virou agenda?\nSegredo do texto. Comente CRM", media_type: "CAROUSEL_ALBUM", permalink: "https://www.instagram.com/p/x/", vezes: 2.44 });
  expect(p).toMatchObject({ tipo: "carrossel", headline: "Sua versão: Seu CRM virou agenda?", tese: "Referência: @perfil, 2,4× o normal do perfil. https://www.instagram.com/p/x/" });
  expect(p.partes).toHaveLength(5);
  expect(JSON.stringify(p)).not.toContain("Segredo do texto");
});
