"use client";

import Link from "next/link";
import { useMembrosHref } from "@/components/membros/MembrosBase";

export default function MembrosNotFound() {
  const href = useMembrosHref();
  return (
    <div className="flex flex-col items-center py-32 text-center">
      <p className="mb-eyebrow">Conteúdo não encontrado</p>
      <h1 className="mb-display mt-4 text-[2.4rem] text-white">Essa aula saiu do ar ou mudou de lugar.</h1>
      <Link href={href("/formacoes")} className="mb-btn-primary mt-8">Ver formações</Link>
    </div>
  );
}
