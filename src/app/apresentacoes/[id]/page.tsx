"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { ApresentacaoPlayer } from "@/components/apresentacoes/ApresentacaoPlayer";

export default function ApresentacaoPage({ params }: { params: { id: string } }) {
  return (
    <AdministrativeAccessGate>
      <ApresentacaoPlayer id={params.id} />
    </AdministrativeAccessGate>
  );
}
