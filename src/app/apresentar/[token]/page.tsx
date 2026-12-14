import type { Metadata } from "next";
import { ApresentacaoPlayer } from "@/components/apresentacoes/ApresentacaoPlayer";

export const metadata: Metadata = { title: "Apresentação", robots: { index: false, follow: false } };

/** Apresentação pelo link público: só assistir (sem edição, dados ou PDF). */
export default function ApresentarPage({ params }: { params: { token: string } }) {
  return <ApresentacaoPlayer id={params.token} tipo="publico" />;
}
