"use client";

import { getSupabaseClient } from "@/lib/supabase";

export async function apApi<T = Record<string, unknown>>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/apresentacoes${path}`, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const json = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) {
    const msg = json.error ?? "Algo deu errado. Tente de novo.";
    throw new Error(/relation .*apresentacoes.* does not exist|schema cache/i.test(msg) ? "As tabelas de apresentações ainda não existem. Rode o SQL do módulo no Supabase." : msg);
  }
  return json;
}

/** Envia uma imagem direto ao Storage (bucket público do módulo) e devolve a URL pública. */
export async function enviarImagem(arquivo: Blob, nome: string): Promise<string> {
  const prep = await apApi<{ bucket: string; path: string; token: string; publicUrl: string }>("/upload", "POST", { nome });
  const { error } = await getSupabaseClient()
    .storage.from(prep.bucket)
    .uploadToSignedUrl(prep.path, prep.token, arquivo, { contentType: arquivo.type || "image/jpeg", upsert: false });
  if (error) {
    const grande = /exceed|too large|payload|413|maximum/i.test(error.message);
    throw new Error(grande ? "Imagem maior que o limite do servidor de arquivos." : error.message);
  }
  return prep.publicUrl;
}
