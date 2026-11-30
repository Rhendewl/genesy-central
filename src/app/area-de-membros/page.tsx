"use client";

import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { AreaMembrosAdmin } from "@/components/membros/admin/AreaMembrosAdmin";

export default function AreaDeMembrosPage() {
  return (
    <AdministrativeAccessGate>
      <AreaMembrosAdmin />
    </AdministrativeAccessGate>
  );
}
