"use client";

import { useParams } from "next/navigation";
import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { FormacaoEditor } from "@/components/membros/admin/FormacaoEditor";

export default function FormacaoPage() {
  const params = useParams<{ id: string }>();
  return (
    <AdministrativeAccessGate>
      <FormacaoEditor cursoId={params.id} />
    </AdministrativeAccessGate>
  );
}
