/**
 * Busca as fotos do Instagram do cliente pela rota /api/apresentacoes/instagram
 * (lado do navegador). Usada na ficha da proposta e na apresentação institucional.
 */

export interface IgResultado {
  perfil: string;
  avatar: string | null;
  /** Até 7 fotos para a espiral da capa. */
  capa: string[];
  /** Os 9 posts mais recentes (grade de social media da proposta). */
  social: string[];
}

/** Reconectar a Meta pedindo o Instagram de volta (quando a busca pede). */
export const LINK_RECONECTAR_IG = `/api/meta/auth?ig=1&return_to=${encodeURIComponent("/marketing/trafego")}`;

export async function buscarInstagram(perfil: string): Promise<IgResultado> {
  const res = await fetch("/api/apresentacoes/instagram", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ perfil }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    motivo?: string;
    username?: string;
    avatar?: string | null;
    capa?: string[];
    social?: string[];
  };
  if (!res.ok) {
    const e = new Error(json.error ?? "Não foi possível buscar o Instagram") as Error & { motivo?: string };
    e.motivo = json.motivo;
    throw e;
  }
  return { perfil: json.username ?? perfil, avatar: json.avatar ?? null, capa: json.capa ?? [], social: json.social ?? [] };
}
