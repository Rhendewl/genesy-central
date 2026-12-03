import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createAdminSupabaseClientSemCache } from "@/lib/supabase-admin";
import { rotuloSessao } from "@/lib/aovivo/agenda";
import { aoVivoBasePath } from "@/lib/aovivo/host";
import { eventoPorSlug, eventoPublico } from "@/lib/aovivo/publico";
import { proximaSessao } from "@/lib/aovivo/server";
import { InscricaoAoVivo } from "@/components/aovivo/publico/InscricaoAoVivo";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const evento = await eventoPorSlug(createAdminSupabaseClientSemCache(), params.slug);
  return { title: evento ? evento.titulo : "Transmissão", description: evento?.descricao.slice(0, 160) || undefined };
}

export default async function InscricaoPage({ params }: Props) {
  const db = createAdminSupabaseClientSemCache();
  const evento = await eventoPorSlug(db, params.slug);
  if (!evento) notFound();
  const h = headers();
  const base = aoVivoBasePath(h.get("x-forwarded-host") ?? h.get("host"));
  const agora = Date.now();
  const sessao = await proximaSessao(db, evento.id, agora);
  return (
    <InscricaoAoVivo
      evento={eventoPublico(evento)}
      base={base}
      sessao={sessao ? { rotulo: rotuloSessao(sessao.inicio, agora), noAr: Date.parse(sessao.inicio) <= agora } : null}
    />
  );
}
