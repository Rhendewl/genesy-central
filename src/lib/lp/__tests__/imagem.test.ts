import { beforeEach, describe, expect, it, vi } from "vitest";

const arquivos = new Map<string, Buffer>();
const envios: string[] = [];
vi.mock("@/lib/supabase-admin", () => ({
  createAdminSupabaseClientSemCache: () => ({
    storage: {
      from: () => ({
        download: async (k: string) => ({ data: arquivos.has(k) ? { arrayBuffer: async () => new Uint8Array(arquivos.get(k)!).buffer } : null }),
        upload: async (k: string, corpo: Buffer) => {
          envios.push(k);
          arquivos.set(k, corpo);
          return { error: null };
        },
        list: async (pasta: string) => ({ data: Array.from(arquivos.keys()).filter((k) => k.startsWith(`${pasta}/`)).map((k) => ({ name: k.slice(pasta.length + 1) })), error: null }),
      }),
    },
  }),
}));
vi.mock("@/lib/supabase-server", () => ({ createServerSupabaseClient: vi.fn() }));

const BASE = "https://supa.teste";
const FOTO = "dono/pagina/foto.webp";

async function carregar() {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", BASE);
  delete (globalThis as { __lpImagens?: unknown }).__lpImagens;
  const sharp = (await import("sharp")).default;
  arquivos.clear();
  envios.length = 0;
  arquivos.set(FOTO, await sharp({ create: { width: 1600, height: 900, channels: 3, background: "#a9472f" } }).webp().toBuffer());
  return { img: await import("../imagem"), srv: await import("../imagem-servidor"), tipos: await import("../types") };
}

describe("imagens das landing pages", () => {
  let m: Awaited<ReturnType<typeof carregar>>;
  beforeEach(async () => {
    m = await carregar();
  });

  it("monta os tamanhos no domínio da página e respeita o máximo", () => {
    const i = m.img.lpImg(`${BASE}/storage/v1/object/public/lp-midia/${FOTO}`, "100vw", false, 1200);
    expect(i.src).toBe(`/api/lp/img/${FOTO}/828`);
    expect(i.srcSet).toContain("/1200 1200w");
    expect(i.srcSet).not.toContain("/1600 ");
    expect(i.srcSet).not.toContain("/48 ");
    expect(m.img.lpMiniatura(`${BASE}/storage/v1/object/public/lp-midia/${FOTO}`)).toBe(`/api/lp/img/${FOTO}/48`);
  });

  it("outro endereço, SVG e a prévia usam o arquivo original", () => {
    for (const u of ["https://outro.com/a.webp", `${BASE}/storage/v1/object/public/lp-midia/dono/p/logo.svg`, `${BASE}/storage/v1/object/public/outro/dono/p/a.webp`]) expect(m.img.lpImg(u, "100vw")).toEqual({ src: u });
    const u = `${BASE}/storage/v1/object/public/lp-midia/${FOTO}`;
    expect(m.img.lpImg(u, "100vw", true)).toEqual({ src: u });
    expect(m.img.caminhoValido("dono/../segredo.webp")).toBe(false);
    expect(m.img.caminhoValido("dono/p/v1/a-828.webp")).toBe(false);
  });

  it("sem versão pronta responde WebP na hora e deixa o AVIF para a próxima", async () => {
    const primeira = await m.srv.versaoDaImagem(FOTO, 480, true);
    expect(primeira).toMatchObject({ formato: "webp", definitiva: false });
    await vi.waitFor(() => expect(envios).toContain("dono/pagina/v1/foto-480.avif"));
    expect(await m.srv.versaoDaImagem(FOTO, 480, true)).toMatchObject({ formato: "avif", definitiva: true });
    expect(await m.srv.versaoDaImagem("dono/pagina/nao-existe.webp", 480, true)).toBeNull();
  });

  it("prepara só o que falta, uma vez por versão da página", async () => {
    const conteudo = m.tipos.normalizarConteudo({ fundo_url: `${BASE}/storage/v1/object/public/lp-midia/${FOTO}` }, "lancamento");
    arquivos.set("dono/pagina/v1/foto-828.avif", Buffer.from("x"));
    m.srv.prepararImagens({ id: "p", updated_at: "1", conteudo });
    m.srv.prepararImagens({ id: "p", updated_at: "1", conteudo });
    await vi.waitFor(() => expect(envios).toHaveLength(4), { timeout: 10000 });
    expect(envios.sort()).toEqual(["foto-1200.avif", "foto-1600.avif", "foto-48.webp", "foto-480.avif"].map((a) => `dono/pagina/v1/${a}`));
  }, 15000);
});
