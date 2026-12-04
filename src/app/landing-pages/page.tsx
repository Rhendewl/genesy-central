"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { LpLista } from "@/components/lp/admin/LpLista";

export default function LandingPagesPage() {
  return (
    <AdministrativeAccessGate>
      <LpLista />
    </AdministrativeAccessGate>
  );
}
