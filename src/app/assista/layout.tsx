import type { Metadata } from "next";
import "./aovivo.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ao Vivo",
  robots: { index: false, follow: false },
};

export default function AssistaLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
