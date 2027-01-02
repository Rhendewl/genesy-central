"use client";

import { MessageCircle } from "lucide-react";
import { Rico } from "@/lib/lp/rico";
import { rastrear } from "./rastreio";

/**
 * Chamada da página quando ela usa o botão do WhatsApp no lugar do formulário.
 * Aparece nos mesmos dois lugares (primeira tela e bloco 5); `ancora` é o id de
 * cada um. O clique vira o evento Contact do pixel. Na prévia o link não abre.
 */
export function LpBotaoWhatsapp({ href, texto, nota, ancora, previa = false }: { href: string | null; texto: string; nota?: string; ancora: string; previa?: boolean }) {
  // Sem link, a prévia ainda mostra o botão (o editor avisa); a página pública não.
  if (!href && !previa) return null;
  return (
    <div className="lp-zap" id={ancora}>
      <a
        className="lp-btn lp-btn-zap"
        href={href ?? "#"}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if (previa) e.preventDefault();
          else rastrear("Contact");
        }}
      >
        <MessageCircle size={22} aria-hidden="true" /> {texto}
      </a>
      {nota && (
        <p className="lp-zap-nota">
          <Rico texto={nota} />
        </p>
      )}
    </div>
  );
}
