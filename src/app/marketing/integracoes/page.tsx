import { Suspense } from "react";
import { Integracoes } from "@/components/marketing/integracoes/Integracoes";

export default function IntegracoesPage() {
  return <Suspense fallback={null}><Integracoes /></Suspense>;
}
