"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useIsStandaloneSurface } from "@/components/layout/useIsStandaloneSurface";

const PlatformLoaderVisual = dynamic(
  () => import("./PlatformLoaderVisual").then(module => module.PlatformLoaderVisual),
  { ssr: false },
);

export function PlatformLoader() {
  const pathname = usePathname();
  const isStandalone = useIsStandaloneSurface();
  const isPublicPage = isStandalone || ["/simular/", "/form/", "/agendar/", "/analise-comercial/", "/coleta/"].some((prefix) => pathname?.startsWith(prefix));
  if (isPublicPage) return null;
  return <PlatformLoaderVisual />;
}
