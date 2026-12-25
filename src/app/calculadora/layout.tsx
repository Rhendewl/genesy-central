import { PainelDoModulo } from "@/components/layout/PainelDoModulo";
import { CalculatorNavigation } from "@/components/calculadora/CalculatorNavigation";
import { ModuleAccessGate } from "@/components/layout/ModuleAccessGate";

export default function CalculadoraLayout({ children }: { children: React.ReactNode }) {
  return <ModuleAccessGate module="calculadora"><PainelDoModulo><CalculatorNavigation />{children}</PainelDoModulo></ModuleAccessGate>;
}
