"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { SalaControle } from "@/components/aovivo/admin/SalaControle";

export default function AoVivoSessaoPage({ params }: { params: { sessaoId: string } }) {
  return (
    <AdministrativeAccessGate>
      <SalaControle sessaoId={params.sessaoId} />
    </AdministrativeAccessGate>
  );
}
