"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { ApresentacoesLista } from "@/components/apresentacoes/ApresentacoesLista";

export default function ApresentacoesPage() {
  return (
    <AdministrativeAccessGate>
      <ApresentacoesLista />
    </AdministrativeAccessGate>
  );
}
