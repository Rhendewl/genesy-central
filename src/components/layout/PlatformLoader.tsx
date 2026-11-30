"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useIsMembrosSurface } from "@/components/membros/useIsMembrosSurface";

const PlatformLoaderVisual = dynamic(
  () => import("./PlatformLoaderVisual").then(module => module.PlatformLoaderVisual),
  { ssr: false },
);

export function PlatformLoader() {
  const pathname = usePathname();
  const isMembros = useIsMembrosSurface();
  const isPublicPage = isMembros || ["/simular/", "/form/", "/agendar/", "/analise-comercial/", "/coleta/"].some((prefix) => pathname?.startsWith(prefix));
  if (isPublicPage) return null;
  return <PlatformLoaderVisual />;
}
