import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createAdminSupabaseClient } from "@/lib/supabase-admin";
import { rotuloSessao, sessoesAbertas } from "@/lib/aovivo/agenda";
import { aoVivoBasePath } from "@/lib/aovivo/host";
import { eventoPorSlug, eventoPublico } from "@/lib/aovivo/publico";
import { InscricaoAoVivo } from "@/components/aovivo/publico/InscricaoAoVivo";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const evento = await eventoPorSlug(createAdminSupabaseClient(), params.slug);
  return { title: evento ? evento.titulo : "Ao Vivo", description: evento?.descricao.slice(0, 160) || undefined };
}

export default async function InscricaoPage({ params }: Props) {
  const evento = await eventoPorSlug(createAdminSupabaseClient(), params.slug);
  if (!evento) notFound();
  const h = headers();
  const base = aoVivoBasePath(h.get("x-forwarded-host") ?? h.get("host"));
  const agora = Date.now();
  const sessoes = sessoesAbertas(evento, agora, 4).map((d) => ({ inicio: d.toISOString(), rotulo: rotuloSessao(d, agora) }));
  return <InscricaoAoVivo evento={eventoPublico(evento)} sessoes={sessoes} base={base} />;
}
