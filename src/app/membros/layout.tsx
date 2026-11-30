import type { Metadata } from "next";
import { Toaster } from "sonner";
import { MembrosBaseProvider } from "@/components/membros/MembrosBase";
import { getMembrosBase } from "@/lib/membros/server";
import "./membros.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Área de membros · Genesy",
  description: "Formações e aulas da Genesy",
  robots: { index: false, follow: false },
};

export default function MembrosLayout({ children }: { children: React.ReactNode }) {
  const base = getMembrosBase();
  return (
    <div className="mb-root font-sans antialiased">
      <div className="mb-bg" aria-hidden="true" />
      <MembrosBaseProvider base={base}>{children}</MembrosBaseProvider>
      <Toaster
        position="bottom-center"
        theme="dark"
        toastOptions={{
          style: {
            background: "rgba(12,14,16,0.92)",
            border: "1px solid rgba(255,255,255,0.12)",
            color: "#f3f5f6",
            backdropFilter: "blur(16px)",
          },
        }}
      />
    </div>
  );
}
