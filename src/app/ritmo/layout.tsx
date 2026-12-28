import { ModuleAccessGate } from "@/components/layout/ModuleAccessGate";
import { PainelDoModulo } from "@/components/layout/PainelDoModulo";

export default function RitmoLayout({ children }: { children: React.ReactNode }) {
  return <PainelDoModulo><ModuleAccessGate module="ritmo">{children}</ModuleAccessGate></PainelDoModulo>;
}
