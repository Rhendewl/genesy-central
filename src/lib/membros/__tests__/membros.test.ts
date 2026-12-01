import { describe, expect, it } from "vitest";
import { resolveVideoEmbed } from "../video";
import { buildCatalogTree, cursoProgress, formatarDuracao, formatarTamanho, localizarAula, proximaAula, semanaAtiva, flattenAulas } from "../progress";
import { gerarSenhaProvisoria, safeFileName, sanitizeRecurso } from "../admin-resources";
import { isMembrosHost, membrosBasePath, membrosHref } from "../host";

describe("resolveVideoEmbed", () => {
  it("converte links do YouTube (watch, youtu.be, shorts) para embed sem cookies", () => {
    for (const link of ["https://www.youtube.com/watch?v=dQw4w9WgXcQ", "youtu.be/dQw4w9WgXcQ", "https://youtube.com/shorts/dQw4w9WgXcQ"]) {
      const embed = resolveVideoEmbed(link);
      expect(embed?.provider).toBe("youtube");
      expect(embed?.embedUrl).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
    }
  });

  it("converte Vimeo, incluindo não listado com hash", () => {
    expect(resolveVideoEmbed("https://vimeo.com/123456789")?.embedUrl).toMatch(/^https:\/\/player\.vimeo\.com\/video\/123456789\?/);
    expect(resolveVideoEmbed("https://vimeo.com/123456789/abc123def")?.embedUrl).toContain("h=abc123def");
  });

  it("aceita Panda Video e o código <iframe> colado inteiro", () => {
    const panda = "https://player-vz-abc.tv.pandavideo.com.br/embed/?v=1234-uuid";
    expect(resolveVideoEmbed(panda)).toEqual({ provider: "panda", embedUrl: panda });
    const iframe = `<iframe id="panda" src="${panda}" allow="fullscreen"></iframe>`;
    expect(resolveVideoEmbed(iframe)?.embedUrl).toBe(panda);
  });

  it("converte Bunny, Loom e Google Drive", () => {
    expect(resolveVideoEmbed("https://iframe.mediadelivery.net/play/123/abc")?.embedUrl).toBe("https://iframe.mediadelivery.net/embed/123/abc");
    expect(resolveVideoEmbed("https://www.loom.com/share/abc123")?.embedUrl).toBe("https://www.loom.com/embed/abc123");
    expect(resolveVideoEmbed("https://drive.google.com/file/d/XYZ/view?usp=sharing")?.embedUrl).toBe("https://drive.google.com/file/d/XYZ/preview");
  });

  it("recusa vazio, texto inválido e http genérico", () => {
    expect(resolveVideoEmbed("")).toBeNull();
    expect(resolveVideoEmbed(null)).toBeNull();
    expect(resolveVideoEmbed("não é link")).toBeNull();
    expect(resolveVideoEmbed("http://exemplo.com/video")).toBeNull();
  });
});

describe("catálogo e progresso", () => {
  const cursos = [{ id: "c1", titulo: "Formação", ordem: 0 }];
  const modulos = [
    { id: "m2", curso_id: "c1", titulo: "Dois", ordem: 1 },
    { id: "m1", curso_id: "c1", titulo: "Um", ordem: 0 },
  ];
  const aulas = [
    { id: "a3", curso_id: "c1", modulo_id: "m2", titulo: "Três", ordem: 0 },
    { id: "a2", curso_id: "c1", modulo_id: "m1", titulo: "Dois", ordem: 1 },
    { id: "a1", curso_id: "c1", modulo_id: "m1", titulo: "Um", ordem: 0 },
  ];
  const materiais = [{ id: "x", aula_id: "a1", tipo: "link", titulo: "Planilha", ordem: 0 }];
  const tree = buildCatalogTree(cursos, modulos, aulas, materiais);

  it("monta a árvore ordenada com materiais", () => {
    expect(tree[0].modulos.map((m) => m.id)).toEqual(["m1", "m2"]);
    expect(flattenAulas(tree[0]).map((a) => a.id)).toEqual(["a1", "a2", "a3"]);
    expect(tree[0].modulos[0].aulas[0].materiais).toHaveLength(1);
  });

  it("calcula progresso e próxima aula", () => {
    const concluidas = new Set(["a1"]);
    expect(cursoProgress(tree[0], concluidas)).toEqual({ total: 3, feitas: 1, pct: 33 });
    expect(proximaAula(flattenAulas(tree[0]), concluidas)?.id).toBe("a2");
    expect(proximaAula(flattenAulas(tree[0]), new Set(["a1", "a2", "a3"]))?.id).toBe("a1");
    expect(localizarAula(tree, "a3")?.modulo.id).toBe("m2");
  });

  it("marca os dias ativos da semana no horário de Fortaleza", () => {
    // Quarta, 02/12/2026 12:00 em Fortaleza
    const agora = new Date("2026-12-02T15:00:00Z");
    const semana = semanaAtiva(
      [
        "2026-11-30T13:00:00Z", // segunda
        "2026-12-02T01:00:00Z", // terça 22h em Fortaleza
        "2026-11-29T13:00:00Z", // domingo da semana anterior
      ],
      agora,
    );
    expect(semana).toEqual([true, true, false, false, false, false, false]);
  });

  it("formata duração e tamanho", () => {
    expect(formatarDuracao(33)).toBe("33 min");
    expect(formatarDuracao(90)).toBe("1h 30min");
    expect(formatarDuracao(null)).toBeNull();
    expect(formatarTamanho(2_621_440)).toBe("2,5 MB");
  });
});

describe("regras do admin", () => {
  it("exige título na criação e aceita atualização parcial", () => {
    expect(sanitizeRecurso("cursos", {}, { parcial: false })).toEqual({ ok: false, error: "Preencha o título" });
    expect(sanitizeRecurso("cursos", { publicado: true }, { parcial: true })).toEqual({ ok: true, values: { publicado: true } });
  });

  it("valida material por tipo e normaliza links", () => {
    expect(sanitizeRecurso("materiais", { titulo: "Link", tipo: "link" }, { parcial: false })).toEqual({ ok: false, error: "Informe o link" });
    const ok = sanitizeRecurso("materiais", { titulo: "Site", tipo: "link", url: "genesycompany.com" }, { parcial: false });
    expect(ok.ok && ok.values.url).toBe("https://genesycompany.com/");
    expect(sanitizeRecurso("materiais", { titulo: "Arq", tipo: "arquivo", storage_path: "../x" }, { parcial: false }).ok).toBe(false);
  });

  it("gera nomes de arquivo e senhas seguras", () => {
    expect(safeFileName("Planilha de Comissão (final).xlsx")).toBe("Planilha-de-Comissao-final.xlsx");
    let i = 0;
    const senha = gerarSenhaProvisoria((max) => i++ % max);
    expect(senha).toHaveLength(10);
    expect(senha).toMatch(/[A-Z]/);
    expect(senha).toMatch(/\d/);
  });
});

describe("domínio da área de membros", () => {
  it("usa caminhos sem prefixo no subdomínio e /membros nos outros", () => {
    expect(isMembrosHost("membros.genesycompany.com")).toBe(true);
    expect(isMembrosHost("dash.genesycompany.com")).toBe(false);
    expect(membrosBasePath("membros.genesycompany.com")).toBe("");
    expect(membrosBasePath("localhost:3000")).toBe("/membros");
    expect(membrosHref("", "/")).toBe("/");
    expect(membrosHref("/membros", "/")).toBe("/membros");
    expect(membrosHref("/membros", "/aula/1")).toBe("/membros/aula/1");
  });
});

describe("links com query na raiz", () => {
  it("não gera barra sobrando antes da query", () => {
    expect(membrosHref("/membros", "/?formacao=1")).toBe("/membros?formacao=1");
    expect(membrosHref("", "/?formacao=1")).toBe("/?formacao=1");
  });
});

describe("progresso do modo visualização", () => {
  it("serializa e lê de volta as aulas concluídas", async () => {
    const { parsePreviewProgress, serializePreviewProgress } = await import("../preview-progress");
    const id = "0b6f9a3e-1c2d-4e5f-8a9b-0c1d2e3f4a5b";
    const raw = serializePreviewProgress({ [id]: "2026-12-01T15:00:00.000Z" });
    const lido = parsePreviewProgress(raw);
    expect(Object.keys(lido)).toEqual([id]);
    expect(lido[id]).toBe("2026-12-01T15:00:00.000Z");
    expect(parsePreviewProgress("lixo.~zz")).toEqual({});
  });
});

describe("medição do vídeo assistido", () => {
  it("conta só reprodução contínua e ignora pulos", async () => {
    const { novoEstado, registrarAmostra, fracaoAssistida } = await import("../watch");
    const estado = novoEstado();
    for (let t = 0; t <= 50; t += 1) registrarAmostra(estado, t);
    registrarAmostra(estado, 95); // pulou para o fim
    registrarAmostra(estado, 96);
    expect(fracaoAssistida(estado.segundos, 100)).toBeCloseTo(0.51, 2);
  });

  it("não soma duas vezes o mesmo trecho e conclui aos 90%", async () => {
    const { novoEstado, registrarAmostra, fracaoAssistida, LIMITE_CONCLUSAO } = await import("../watch");
    const estado = novoEstado();
    for (let t = 0; t <= 30; t += 0.5) registrarAmostra(estado, t);
    estado.ultimo = null;
    for (let t = 0; t <= 30; t += 0.5) registrarAmostra(estado, t);
    expect(fracaoAssistida(estado.segundos, 100)).toBeCloseTo(0.3, 2);
    estado.ultimo = null;
    for (let t = 30; t <= 90; t += 1) registrarAmostra(estado, t);
    expect(fracaoAssistida(estado.segundos, 100)).toBeGreaterThanOrEqual(LIMITE_CONCLUSAO);
  });

  it("serializa em intervalos e lê de volta", async () => {
    const { serializarSegundos, lerSegundos } = await import("../watch");
    const s = new Set([0, 1, 2, 3, 10, 11, 40]);
    const raw = serializarSegundos(s);
    expect(raw).toBe("0-3,10-11,40-40");
    expect(Array.from(lerSegundos(raw)).sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 10, 11, 40]);
    expect(lerSegundos("lixo").size).toBe(0);
  });
});
