import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";

export default function VgvLayout({ children }: { children: React.ReactNode }) {
  return <AdministrativeAccessGate>{children}</AdministrativeAccessGate>;
}
