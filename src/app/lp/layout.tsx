import type { Metadata, Viewport } from "next";
import { lpFontes } from "@/lib/lp/fontes";
import "./lp.css";

// Sempre busca os dados na hora: o que é publicado no painel aparece no próximo acesso.
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";
export const revalidate = 0;

// Página pública sem a marca da plataforma: título vem da página, ícone neutro.
export const metadata: Metadata = {
  title: "Página",
  manifest: null,
  icons: { icon: "/lp-icon.svg", shortcut: "/lp-icon.svg", apple: "/lp-icon.svg" },
  appleWebApp: { capable: false },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function LpLayout({ children }: { children: React.ReactNode }) {
  return <div className={lpFontes}>{children}</div>;
}
