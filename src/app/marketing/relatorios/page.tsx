import { redirect } from "next/navigation";

/**
 * A Central do Instagram saiu: as conexões foram pra Marketing › Integrações e a publicação e as
 * automações do Direct, pra Obra Digital. Links antigos chegam no lugar novo.
 */
export default function CentralDoInstagramAntiga({ searchParams: q }: { searchParams: Record<string, string | string[] | undefined> }) {
  if (q.instagram_connected || q.instagram_error) {
    const p = new URLSearchParams();
    for (const k of ["instagram_connected", "instagram_error"]) { const v = q[k]; if (typeof v === "string") p.set(k, v); }
    redirect(`/marketing/integracoes?${p}`);
  }
  redirect(q.area === "automations" ? "/ritmo?tela=instagram&sub=automacoes" : "/ritmo?tela=instagram");
}
