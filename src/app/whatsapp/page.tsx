"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { CentralWhatsapp } from "@/components/whatsapp-central/Central";

export default function WhatsappPage() {
  return (
    <AdministrativeAccessGate>
      <CentralWhatsapp />
    </AdministrativeAccessGate>
  );
}
