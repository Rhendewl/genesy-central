import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";

export default function OnboardingLayout({ children }: { children: React.ReactNode }) {
  return <AdministrativeAccessGate>{children}</AdministrativeAccessGate>;
}
