import type { Metadata } from "next";
import { lpFontes } from "@/lib/lp/fontes";
import "../lp/lp.css";

export const metadata: Metadata = { title: "Prévia", robots: { index: false, follow: false } };

export default function LpPreviaLayout({ children }: { children: React.ReactNode }) {
  return <div className={lpFontes}>{children}</div>;
}
