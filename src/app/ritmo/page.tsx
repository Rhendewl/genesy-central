import { Suspense } from "react";
import { Ritmo } from "@/components/ritmo/Ritmo";

export default function RitmoPage() {
  return <Suspense fallback={null}><Ritmo /></Suspense>;
}
