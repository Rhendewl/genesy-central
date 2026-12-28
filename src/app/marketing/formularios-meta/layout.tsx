import { AdministrativeAccessGate } from "@/components/layout/AdministrativeAccessGate";

export default function FormulariosMetaLayout({ children }: { children: React.ReactNode }) {
  return <AdministrativeAccessGate>{children}</AdministrativeAccessGate>;
}
