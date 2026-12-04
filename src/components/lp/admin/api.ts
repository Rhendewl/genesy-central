"use client";

import { getSupabaseClient } from "@/lib/supabase";
import type { LpLead, LpPagina, LpPasta } from "@/lib/lp/types";

export async function lpApi<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/landing-pages${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new Error(json.error ?? "Algo deu errado. Tente de novo.");
  return json;
}

export interface PaginaResumo extends LpPagina {
  visitas: number;
  leads: number;
}

export interface ListaPayload {
  pastas: LpPasta[];
  paginas: PaginaResumo[];
  clientes: { id: string; nome: string }[];
  capi_disponivel: boolean;
}

export interface Pipeline {
  id: string;
  name: string;
  crm_stages: { id: string; name: string; order_index: number; is_active: boolean }[];
}

export interface PaginaCompleta {
  pagina: LpPagina;
  leads: LpLead[];
  total_leads: number;
  total_visitas: number;
  pastas: { id: string; nome: string }[];
  pipelines: Pipeline[];
  capi_disponivel: boolean;
}

export function conversao(visitas: number, leads: number): string {
  if (!visitas) return "–";
  return `${((leads / visitas) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

// ── Envio de imagens ─────────────────────────────────────────────────────────
// A foto é reduzida e convertida para WebP no próprio navegador antes de subir
// (uma foto de 6 MB vira ~250 KB), então o envio leva o tempo de um arquivo
// pequeno. Em navegador que não gera WebP (Safari antigo) vai JPEG, ou PNG se a
// imagem tiver transparência. SVG vai como está.

interface Preparada {
  blob: Blob;
  nome: string;
  tipo: string;
}

function paraBlob(canvas: HTMLCanvasElement, tipo: string, qualidade: number): Promise<Blob | null> {
  return new Promise((ok) => canvas.toBlob(ok, tipo, qualidade));
}

async function preparar(file: File, max: number): Promise<Preparada> {
  const original: Preparada = { blob: file, nome: file.name, tipo: file.type };
  if (file.type === "image/svg+xml" || typeof createImageBitmap === "undefined") return original;
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * escala));
    canvas.height = Math.max(1, Math.round(bitmap.height * escala));
    const ctx = canvas.getContext("2d");
    if (!ctx) return original;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const semExt = file.name.replace(/\.[^.]+$/, "") || "imagem";
    let blob = await paraBlob(canvas, "image/webp", 0.8);
    let nome = `${semExt}.webp`;
    if (!blob || blob.type !== "image/webp") {
      const png = file.type === "image/png";
      blob = await paraBlob(canvas, png ? "image/png" : "image/jpeg", 0.82);
      nome = `${semExt}.${png ? "png" : "jpg"}`;
    }
    if (!blob || (escala === 1 && blob.size >= file.size)) return original;
    return { blob, nome, tipo: blob.type };
  } catch {
    return original;
  }
}

/**
 * Envia imagens da página direto ao Storage: prepara todas, pede as URLs
 * assinadas numa chamada só e sobe até 3 ao mesmo tempo. `aoSubir` avisa cada
 * uma que termina (na ordem em que terminam). Devolve os endereços na ordem
 * dos arquivos (null onde falhou).
 */
/** `destino`: id da página, ou "pasta:<id>" para a logomarca do padrão do cliente. */
export async function enviarImagens(paginaId: string, files: File[], max: number, aoSubir?: (indice: number, url: string | null) => void): Promise<(string | null)[]> {
  const validas = files.map((f) => f.type.startsWith("image/") && f.size <= 25 * 1024 * 1024);
  const preparadas = await Promise.all(files.map((f, i) => (validas[i] ? preparar(f, max) : null)));
  const nomes = preparadas.map((p) => p?.nome ?? "invalida");
  const r = await lpApi<{ bucket: string; envios: ({ path: string; token: string; publicUrl: string } | null)[] }>(paginaId.startsWith("pasta:") ? `/pastas/${paginaId.slice(6)}/upload` : `/paginas/${paginaId}/upload`, "POST", { nomes });
  const urls: (string | null)[] = files.map(() => null);
  let proxima = 0;
  async function trabalhador() {
    while (proxima < files.length) {
      const i = proxima++;
      const p = preparadas[i];
      const envio = r.envios[i];
      if (p && envio) {
        // cacheControl de um ano: o nome do arquivo é único, então nunca muda.
        const { error } = await getSupabaseClient().storage.from(r.bucket).uploadToSignedUrl(envio.path, envio.token, p.blob, { contentType: p.tipo, cacheControl: "31536000", upsert: false });
        if (!error) urls[i] = envio.publicUrl;
      }
      aoSubir?.(i, urls[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, files.length) }, trabalhador));
  return urls;
}

export async function enviarImagem(paginaId: string, file: File, max = 1920): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Envie uma imagem JPG, PNG, WebP ou SVG.");
  if (file.size > 25 * 1024 * 1024) throw new Error("A imagem pode ter até 25 MB.");
  const [url] = await enviarImagens(paginaId, [file], max);
  if (!url) throw new Error("Não foi possível enviar a imagem. Tente de novo.");
  return url;
}
