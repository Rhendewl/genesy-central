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

/**
 * Reduz a foto antes do envio (lado maior até `max` px). Foto pesada é o que
 * mais atrasa uma landing page no celular. PNG continua PNG (logomarca com
 * fundo transparente); o resto vira JPEG. SVG vai como está.
 */
async function reduzir(file: File, max: number): Promise<{ blob: Blob; nome: string; tipo: string }> {
  const original = { blob: file as Blob, nome: file.name, tipo: file.type };
  if (file.type === "image/svg+xml" || typeof createImageBitmap === "undefined") return original;
  try {
    const bitmap = await createImageBitmap(file);
    const escala = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const png = file.type === "image/png";
    if (escala === 1 && file.size < 600 * 1024) return original;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * escala);
    canvas.height = Math.round(bitmap.height * escala);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const tipo = png ? "image/png" : "image/jpeg";
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, 0.84));
    if (!blob || blob.size >= file.size) return original;
    return { blob, nome: file.name.replace(/\.[^.]+$/, png ? ".png" : ".jpg"), tipo };
  } catch {
    return original;
  }
}

/** Envia uma imagem da página direto ao Storage e devolve o endereço público. */
export async function enviarImagem(paginaId: string, file: File, max = 2200): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("Envie uma imagem JPG, PNG, WebP ou SVG.");
  if (file.size > 15 * 1024 * 1024) throw new Error("A imagem pode ter até 15 MB.");
  const { blob, nome, tipo } = await reduzir(file, max);
  const p = await lpApi<{ bucket: string; path: string; token: string; publicUrl: string }>(`/paginas/${paginaId}/upload`, "POST", { nome });
  const { error } = await getSupabaseClient().storage.from(p.bucket).uploadToSignedUrl(p.path, p.token, blob, { contentType: tipo, upsert: false });
  if (error) throw new Error(error.message);
  return p.publicUrl;
}
