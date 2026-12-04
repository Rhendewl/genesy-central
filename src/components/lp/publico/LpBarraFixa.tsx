"use client";

import { useEffect, useState } from "react";

/** Botão fixo no rodapé do celular; aparece quando o formulário sai da tela. */
export function LpBarraFixa({ texto }: { texto: string }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const alvo = document.getElementById("cadastro");
    if (!alvo || typeof IntersectionObserver === "undefined") return;
    // Só depois que a pessoa rolou um pouco: no topo já existe um botão à vista.
    let fora = false;
    const atualizar = () => setVisivel(fora && window.scrollY > 320);
    const obs = new IntersectionObserver(([entrada]) => {
      fora = !entrada.isIntersecting;
      atualizar();
    }, { threshold: 0.05 });
    obs.observe(alvo);
    window.addEventListener("scroll", atualizar, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener("scroll", atualizar);
    };
  }, []);

  return (
    <div className="lp-barra" data-visivel={visivel} aria-hidden={!visivel}>
      <a className="lp-btn lp-btn-cheio" href="#cadastro" tabIndex={visivel ? 0 : -1}>
        {texto}
      </a>
    </div>
  );
}
