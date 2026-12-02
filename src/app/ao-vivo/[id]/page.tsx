"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { EventoEditor } from "@/components/aovivo/admin/EventoEditor";

export default function AoVivoEventoPage({ params }: { params: { id: string } }) {
  return (
    <AdministrativeAccessGate>
      <EventoEditor id={params.id} />
    </AdministrativeAccessGate>
  );
}
