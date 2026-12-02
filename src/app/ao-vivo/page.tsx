"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { AoVivoLista } from "@/components/aovivo/admin/AoVivoLista";

export default function AoVivoPage() {
  return (
    <AdministrativeAccessGate>
      <AoVivoLista />
    </AdministrativeAccessGate>
  );
}
