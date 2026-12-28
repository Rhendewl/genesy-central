import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";
import { PainelDoModulo } from "@/components/layout/PainelDoModulo";

export default function PerformanceLayout({ children }: { children: React.ReactNode }) {
  return <PainelDoModulo><AdministrativeAccessGate>{children}</AdministrativeAccessGate></PainelDoModulo>;
}
