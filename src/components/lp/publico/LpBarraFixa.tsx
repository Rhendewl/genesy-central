"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { rastrear } from "./rastreio";

/**
 * Botão fixo no rodapé do celular; aparece quando nenhuma das chamadas
 * (formulário ou botão do WhatsApp) está na tela. Com `whatsapp`, abre a
 * conversa direto; sem ele, desce até o formulário.
 */
export function LpBarraFixa({ texto, whatsapp, previa = false }: { texto: string; whatsapp?: string | null; previa?: boolean }) {
  const [visivel, setVisivel] = useState(false);

  useEffect(() => {
    const alvos = ["cadastro", "cadastro-2"].map((id) => document.getElementById(id)).filter((el): el is HTMLElement => Boolean(el));
    if (!alvos.length || typeof IntersectionObserver === "undefined") return;
    const naTela = new Set<Element>();
    // Só depois que a pessoa rolou um pouco: no topo já existe um botão à vista.
    const atualizar = () => setVisivel(naTela.size === 0 && window.scrollY > 320);
    const obs = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          if (e.isIntersecting) naTela.add(e.target);
          else naTela.delete(e.target);
        }
        atualizar();
      },
      { threshold: 0.05 },
    );
    alvos.forEach((el) => obs.observe(el));
    window.addEventListener("scroll", atualizar, { passive: true });
    return () => {
      obs.disconnect();
      window.removeEventListener("scroll", atualizar);
    };
  }, []);

  return (
    <div className="lp-barra" data-visivel={visivel} aria-hidden={!visivel}>
      {whatsapp ? (
        <a
          className="lp-btn lp-btn-cheio lp-btn-zap"
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          tabIndex={visivel ? 0 : -1}
          onClick={(e) => {
            if (previa) e.preventDefault();
            else rastrear("Contact");
          }}
        >
          <MessageCircle size={20} aria-hidden="true" /> {texto}
        </a>
      ) : (
        <a className="lp-btn lp-btn-cheio" href="#cadastro-2" tabIndex={visivel ? 0 : -1}>
          {texto}
        </a>
      )}
    </div>
  );
}
