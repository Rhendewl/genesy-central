import { redirect } from "next/navigation";

/** Endereço antigo do modelo único: os modelos agora ficam na lista de apresentações. */
export default function ModeloAntigoPage() {
  redirect("/apresentacoes");
}
