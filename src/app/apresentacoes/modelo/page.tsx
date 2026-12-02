"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { ApresentacaoPlayer } from "@/components/apresentacoes/ApresentacaoPlayer";

export default function ModeloApresentacaoPage() {
  return (
    <AdministrativeAccessGate>
      <ApresentacaoPlayer id="modelo" />
    </AdministrativeAccessGate>
  );
}
