import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";

export default function ObjetivosLayout({ children }: { children: React.ReactNode }) {
  return <AdministrativeAccessGate>{children}</AdministrativeAccessGate>;
}
