import type { Metadata, Viewport } from "next";
import "./aovivo.css";

export const dynamic = "force-dynamic";

// Página pública sem a marca da plataforma: título vem do evento, ícone neutro.
export const metadata: Metadata = {
  title: "Transmissão",
  robots: { index: false, follow: false },
  manifest: null,
  icons: { icon: "/aovivo-icon.svg", shortcut: "/aovivo-icon.svg", apple: "/aovivo-icon.svg" },
  appleWebApp: { capable: false, title: "Transmissão" },
};

export const viewport: Viewport = { themeColor: "#ffffff" };

export default function AssistaLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
