import type { Metadata } from "next";

export const metadata: Metadata = { title: "Página não encontrada", robots: { index: false, follow: false } };

/** Endereço sem página (lp.genesycompany.com sozinho). */
export default function LpRaiz() {
  return (
    <main className="lp-aviso">
      <h1>Nada por aqui</h1>
      <p>Confira o endereço completo da página que você recebeu.</p>
    </main>
  );
}
