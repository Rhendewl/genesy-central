"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useIsMembrosSurface } from "@/components/membros/useIsMembrosSurface";

const PrivateAuthLayout = dynamic(
  () => import("./PrivateAuthLayout").then(module => module.PrivateAuthLayout),
);

export function AuthLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isMembros = useIsMembrosSurface();
  if (isMembros) return <>{children}</>;
  const isLightweightPublicPage = ["/assinar/", "/simular/", "/form/", "/agendar/", "/analise-comercial/", "/coleta/"].some((prefix) => pathname?.startsWith(prefix));
  if (isLightweightPublicPage) return <main className="min-h-dvh">{children}</main>;
  return <PrivateAuthLayout>{children}</PrivateAuthLayout>;
}
