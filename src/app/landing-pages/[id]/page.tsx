"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { LpEditor } from "@/components/lp/admin/LpEditor";

export default function LandingPageEditorPage({ params }: { params: { id: string } }) {
  return (
    <AdministrativeAccessGate>
      <LpEditor id={params.id} />
    </AdministrativeAccessGate>
  );
}
