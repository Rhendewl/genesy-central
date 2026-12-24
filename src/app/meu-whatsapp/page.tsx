"use client";

import { Suspense } from "react";
import { MeuWhatsapp } from "@/components/meu-whatsapp/MeuWhatsapp";

export default function MeuWhatsappPage() {
  return (
    <Suspense fallback={null}>
      <MeuWhatsapp />
    </Suspense>
  );
}
