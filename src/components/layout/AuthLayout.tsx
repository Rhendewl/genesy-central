"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useIsStandaloneSurface } from "@/components/layout/useIsStandaloneSurface";

const PrivateAuthLayout = dynamic(
  () => import("./PrivateAuthLayout").then(module => module.PrivateAuthLayout),
);

export function AuthLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isStandalone = useIsStandaloneSurface();
  if (isStandalone) return <>{children}</>;
  const isLightweightPublicPage = ["/assinar/", "/simular/", "/form/", "/agendar/", "/analise-comercial/", "/coleta/"].some((prefix) => pathname?.startsWith(prefix));
  if (isLightweightPublicPage) return <main className="min-h-dvh">{children}</main>;
  return <PrivateAuthLayout>{children}</PrivateAuthLayout>;
}
