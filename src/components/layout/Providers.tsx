"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useIsStandaloneSurface } from "@/components/layout/useIsStandaloneSurface";

const AuthenticatedProviders = dynamic(
  () => import("./AuthenticatedProviders").then(module => module.AuthenticatedProviders),
);

const PUBLIC_PREFIXES = ["/simular/", "/form/", "/agendar/", "/portal/", "/convite/", "/analise-comercial/", "/coleta/"];

export function Providers({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isStandalone = useIsStandaloneSurface();
  const isPublic = isStandalone || PUBLIC_PREFIXES.some(prefix => pathname?.startsWith(prefix));
  if (isPublic) return <>{children}</>;
  return <AuthenticatedProviders>{children}</AuthenticatedProviders>;
}
