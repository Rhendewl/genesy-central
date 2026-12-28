import { PainelDoModulo } from "@/components/layout/PainelDoModulo";
import { ModuleAccessGate } from "@/components/layout/ModuleAccessGate";

export default function TrafegoLayout({ children }: { children: React.ReactNode }) {
  return <ModuleAccessGate module="trafego"><PainelDoModulo>{children}</PainelDoModulo></ModuleAccessGate>;
}
