import { NextResponse } from "next/server";
import { comAcesso, contasDoInstagram, situacao } from "@/lib/ritmo/servidor";

export const dynamic = "force-dynamic";

export const GET = () => comAcesso(async ({ db, dono, pessoa }) => {
  const [s, contas] = await Promise.all([situacao(db, dono, pessoa), contasDoInstagram(db, dono)]);
  return NextResponse.json({ ...s, contas });
});
