"use client";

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

/**
 * Envia uma imagem direto ao Storage (bucket público do módulo) e devolve a URL pública.
 *
 * PUT direto na URL assinada, sem o cliente Supabase do navegador: ele confere e
 * renova a sessão de login antes de cada envio e, quando essa conferência trava,
 * a imagem demorava ou nem chegava. O token da URL já autoriza o envio.
 */
export async function enviarImagem(arquivo: Blob, nome: string): Promise<string> {
  const prep = await apApi<{ bucket: string; path: string; token: string; publicUrl: string }>("/upload", "POST", { nome });
  const origem = new URL(prep.publicUrl).origin;
  const caminho = prep.path.split("/").map(encodeURIComponent).join("/");
  const url = `${origem}/storage/v1/object/upload/sign/${prep.bucket}/${caminho}?token=${encodeURIComponent(prep.token)}`;
  let ultimoErro = "Não foi possível enviar a imagem";
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const ctrl = new AbortController();
    const limite = window.setTimeout(() => ctrl.abort(), 45_000);
    try {
      const res = await fetch(url, {
        method: "PUT",
        // Nome único por envio: o navegador pode guardar a imagem por 1 ano.
        headers: { "Content-Type": arquivo.type || "image/jpeg", "x-upsert": "false", "cache-control": "max-age=31536000" },
        body: arquivo,
        signal: ctrl.signal,
      });
      if (res.ok) return prep.publicUrl;
      const txt = await res.text().catch(() => "");
      if (res.status === 413 || /exceed|too large|payload|maximum/i.test(txt)) throw new Error("Imagem maior que o limite do servidor de arquivos.");
      // Repetição de um envio que já tinha chegado.
      if (res.status === 409 || /already exists|Duplicate/i.test(txt)) return prep.publicUrl;
      ultimoErro = txt.slice(0, 160) || `Servidor de arquivos respondeu ${res.status}`;
    } catch (e) {
      if (e instanceof Error && /maior que o limite/.test(e.message)) throw e;
      ultimoErro = ctrl.signal.aborted ? "O envio da imagem demorou demais. Verifique a internet e tente de novo." : "Falha de rede ao enviar a imagem.";
    } finally {
      window.clearTimeout(limite);
    }
  }
  throw new Error(ultimoErro);
}


/** Gera (ou reaproveita) o link público da apresentação e copia para a área de transferência. */
export async function copiarLink(id: string): Promise<string> {
  const { toast } = await import("sonner");
  try {
    const r = await apApi<{ url: string }>(`/${id}/link`, "POST");
    try {
      await navigator.clipboard.writeText(r.url);
      toast.success("Link copiado. É só enviar ao cliente.", { description: r.url });
    } catch {
      toast.message("Link da apresentação", { description: r.url, duration: 15000 });
    }
    return r.url;
  } catch (e) {
    toast.error(e instanceof Error ? e.message : "Não foi possível gerar o link");
    throw e;
  }
}
