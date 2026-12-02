"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { ApresentacaoPlayer } from "@/components/apresentacoes/ApresentacaoPlayer";

export default function ModeloApresentacaoPage({ params }: { params: { id: string } }) {
  return (
    <AdministrativeAccessGate>
      <ApresentacaoPlayer id={params.id} tipo="modelo" />
    </AdministrativeAccessGate>
  );
}
