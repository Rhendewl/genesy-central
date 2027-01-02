import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { lpUrlPublica } from "@/lib/lp/host";
import { semMarcas } from "@/lib/lp/rico";
import { prepararImagens } from "@/lib/lp/imagem-servidor";
import { paginaPublicaRapida } from "@/lib/lp/server";
import { LpPagina } from "@/components/lp/publico/LpPagina";
import { LpRastreio } from "@/components/lp/publico/LpRastreio";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

type Props = { params: { slug: string } };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const pagina = await paginaPublicaRapida(params.slug);
  if (!pagina) return { title: "Página não encontrada", robots: { index: false, follow: false } };
  const c = pagina.conteudo;
  const titulo = semMarcas(c.seo_titulo || c.titulo || pagina.nome);
  const descricao = semMarcas(c.seo_descricao || c.subtitulo) || undefined;
  const url = lpUrlPublica(pagina.slug);
  return {
    title: titulo,
    description: descricao,
    alternates: { canonical: url },
    openGraph: { title: titulo, description: descricao, url, type: "website", locale: "pt_BR", images: c.fundo_url ? [{ url: c.fundo_url }] : undefined },
    twitter: { card: c.fundo_url ? "summary_large_image" : "summary", title: titulo, description: descricao },
  };
}

export default async function LandingPage({ params }: Props) {
  const pagina = await paginaPublicaRapida(params.slug);
  if (!pagina) notFound();
  prepararImagens(pagina); // em segundo plano; não segura a resposta
  return (
    <>
      <LpRastreio slug={pagina.slug} pixelId={pagina.meta_pixel_id} />
      <LpPagina slug={pagina.slug} modelo={pagina.modelo} conteudo={pagina.conteudo} />
    </>
  );
}
