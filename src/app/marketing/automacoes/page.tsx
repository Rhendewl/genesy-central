import { redirect } from "next/navigation";

/** As automações do Direct moraram na Central do Instagram; agora ficam na Obra Digital. */
export default function MarketingInstagramPage() {
  redirect("/ritmo?tela=instagram&sub=automacoes");
}
