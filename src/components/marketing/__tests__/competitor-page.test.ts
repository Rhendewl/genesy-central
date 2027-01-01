import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
vi.mock("@/components/layout/Header", () => ({
  Header: ({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: import("react").ReactNode }) => createElement("header", null, createElement("h1", null, title), subtitle, actions),
}));
vi.mock("@/hooks/useModuleAccess", () => ({ useModuleAccess: () => ({ hasAccess: true, isLoading: false }) }));
import Page from "@/app/marketing/concorrentes/page";

let host: HTMLDivElement, root: Root;
beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true, ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

const id = "11111111-1111-4111-8111-111111111111";
const vazio = { profiles: [], posts: [], history: [], configured: false, isAdmin: true, truncated: false, voce: null, guardados: null };
const perfil = { id, username: "perfil_teste", name: "Perfil Teste | Marketing", active: true, followers_count: 1200, last_sync_at: "2026-12-31T12:00:00Z", next_sync_at: new Date(Date.now() + 86_400_000).toISOString(), sync_error: null, partial: true, avatar_url: null, growth: { percent: 2.5, days: 30 } };
const posts = [40, 10, 10, 10, 10].map((v, i) => ({ id: String(i + 1), profile_id: id, media_type: "IMAGE", caption: i ? `Post ${i}` : "Como escolher um imóvel?\nComente GUIA", permalink: "https://www.instagram.com/p/teste/", published_at: `2026-12-2${i}T12:00:00Z`, collected_at: "2026-12-31T12:00:00Z", like_count: v, comments_count: 0, interactions: v, baseline: 16, sample: 5, score: v / 16 }));
const cheio = { ...vazio, configured: true, profiles: [perfil], posts };
const botao = (texto: string, raiz: ParentNode = document) => Array.from(raiz.querySelectorAll("button")).find((b) => b.textContent?.trim().includes(texto))!;
/** Responde por endereço: dados, fotos, curva e escrita. */
function servir(dados: unknown, post?: () => Response) {
  const f = vi.fn(async (url: string, o?: RequestInit) => o?.method === "POST" ? post!() : url.includes("/avatars") ? Response.json({ avatars: { [id]: "https://scontent.cdninstagram.com/foto.jpg" } }) : url.includes("/curve") ? Response.json({ pontos: [] }) : Response.json(typeof dados === "function" ? dados() : dados));
  vi.stubGlobal("fetch", f);
  return f;
}
const abrir = () => act(async () => root.render(createElement(Page)));

it("mostra o convite e o aviso de conexão quando não há nada, sem dado inventado", async () => {
  servir(vazio); await abrir();
  expect(host.textContent).toContain("Quem você quer acompanhar?");
  expect(host.textContent).toContain("Conecte uma conta do Instagram");
  expect(host.querySelector("article")).toBeNull();
});
it("quem não administra não vê ações de gestão", async () => {
  servir({ ...cheio, isAdmin: false }); await abrir();
  expect(host.textContent).not.toContain("Adicionar perfil");
  await act(async () => (host.querySelector(`[aria-label="Ver só @perfil_teste"]`) as HTMLButtonElement).click());
  expect(host.textContent).not.toContain("Pausar");
});
it("avisa quando a leitura falha e deixa tentar de novo", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "Migração pendente" }), { status: 503 })));
  await abrir();
  expect(host.querySelector('[role="alert"]')?.textContent).toContain("Migração pendente");
});
it("mostra a foto do perfil e volta para as iniciais se ela não abrir", async () => {
  servir(cheio); await abrir();
  const chip = host.querySelector(`[aria-label="Ver só @perfil_teste"]`)!;
  const foto = chip.querySelector("img")!;
  expect(foto.src).toBe("https://scontent.cdninstagram.com/foto.jpg");
  expect(foto.getAttribute("referrerpolicy")).toBe("no-referrer");
  await act(async () => { foto.dispatchEvent(new Event("error")); });
  expect(chip.querySelector("img")).toBeNull();
  expect(chip.textContent).toContain("PT");
});
it("ordena pelos mais fortes, abre a ficha e isola um perfil", async () => {
  servir(cheio); await abrir();
  expect(host.querySelectorAll("article")).toHaveLength(5);
  expect(host.querySelector("article")?.textContent).toContain("2,5×");
  await act(async () => (host.querySelector("article button") as HTMLButtonElement).click());
  const ficha = document.querySelector('[role="dialog"]')!;
  expect(ficha.textContent).toContain("Abre com pergunta");
  expect(ficha.textContent).toContain("Pede comentário");
  expect(ficha.querySelector('a[target="_blank"]')?.getAttribute("rel")).toBe("noopener noreferrer");
  // Sem a tabela de guardados no banco, o botão não aparece.
  expect(botao("Guardar", ficha)).toBeUndefined();
  await act(async () => (ficha.querySelector('[aria-label="Fechar"]') as HTMLButtonElement).click());
  await act(async () => (host.querySelector(`[aria-label="Ver só @perfil_teste"]`) as HTMLButtonElement).click());
  expect(host.querySelector('[aria-label="Perfil @perfil_teste"]')?.textContent).toContain("Pausar");
});
it("leva o post para a Prancheta", async () => {
  const f = servir(cheio, () => Response.json({ planta: "x" }, { status: 201 })); await abrir();
  await act(async () => (host.querySelector("article button") as HTMLButtonElement).click());
  await act(async () => botao("Virar pauta").click());
  const chamada = f.mock.calls.find((c) => c[1]?.method === "POST")!;
  expect(chamada[0]).toBe("/api/marketing/competitors/pauta");
  expect(JSON.parse(String(chamada[1]!.body))).toMatchObject({ profile: id, post: "1", vezes: 2.5 });
  expect(document.querySelector('a[href="/ritmo?tela=prancheta"]')).not.toBeNull();
});
it("adiciona pelo link, mantém o perfil se a coleta falhar e diz o motivo", async () => {
  let entrou = false;
  const f = servir(() => ({ ...cheio, posts: [], profiles: entrou ? [{ ...perfil, username: "perfil_novo", name: null, sync_error: "Perfil indisponível" }] : [] }), () => { entrou = true; return Response.json({ success: true, profile: { id, username: "perfil_novo" }, collection: { success: false, error: "Perfil indisponível" } }, { status: 201 }); });
  await abrir();
  await act(async () => botao("Adicionar perfil", host).click());
  const campo = document.querySelector<HTMLInputElement>("#cc-arroba")!;
  const enviar = document.querySelector<HTMLButtonElement>('button[form="cc-adicionar"]')!;
  expect(enviar.disabled).toBe(true);
  await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, "https://www.instagram.com/perfil_novo/"); campo.dispatchEvent(new Event("input", { bubbles: true })); });
  expect(document.querySelector('[role="dialog"]')?.textContent).toContain("@perfil_novo");
  await act(async () => { document.querySelector<HTMLFormElement>("#cc-adicionar")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
  expect(JSON.parse(String(f.mock.calls.find((c) => c[1]?.method === "POST")![1]!.body))).toMatchObject({ action: "add", collect: true, username: "https://www.instagram.com/perfil_novo/" });
  expect(host.textContent).toContain("Perfil adicionado. Perfil indisponível");
});
const conta = { id, username: "conta_consulta", name: null, profile_picture_url: null, status: "connected", last_error: null, expired: false, last_used_at: null };
it("oferece conectar, pede para reconectar e não oferece a quem não administra", async () => {
  servir({ ...vazio, discovery: { configured: false, source: null, loginAvailable: true, account: null } }); await abrir();
  expect(host.querySelector('a[href="/api/marketing/competitors/connect"]')?.textContent).toContain("Conectar conta");
  await act(async () => root.unmount()); root = createRoot(host);
  servir({ ...vazio, discovery: { configured: false, source: null, loginAvailable: true, account: { ...conta, status: "error", last_error: "A credencial expirou." } } }); await abrir();
  expect(host.textContent).toContain("Reconecte @conta_consulta");
  expect(host.textContent).toContain("A credencial expirou.");
  await act(async () => root.unmount()); root = createRoot(host);
  servir({ ...vazio, isAdmin: false, discovery: { configured: false, source: null, loginAvailable: true, account: null } }); await abrir();
  expect(host.querySelector('a[href="/api/marketing/competitors/connect"]')).toBeNull();
  expect(host.textContent).toContain("Peça a um administrador");
});
