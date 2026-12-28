"use client";

import { PainelDoModulo } from "@/components/layout/PainelDoModulo";
import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { ApresentacoesLista } from "@/components/apresentacoes/ApresentacoesLista";

export default function ApresentacoesPage() {
  return (
    <AdministrativeAccessGate>
      <PainelDoModulo><ApresentacoesLista /></PainelDoModulo>
    </AdministrativeAccessGate>
  );
}
