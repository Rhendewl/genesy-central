"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Images, MessageCircle } from "lucide-react";
import { InstagramStudio } from "@/components/marketing/instagram/InstagramStudio";
import "./instagram-obra.css";

type Sub = "posts" | "automations";

/** O que a Central do Instagram fazia e a Obra Digital não: a fila de publicação e as automações do Direct. */
export function InstagramObra({ inicial = "posts" }: { inicial?: Sub }) {
  const [sub, setSub] = useState<Sub>(inicial);
  const semMovimento = useReducedMotion();
  return (
    <div className="rt-ig">
      <div className="rt-ig-cab">
        <div>
          <h2>Instagram</h2>
          <p>Publicações enviadas pela plataforma e as automações que respondem comentários e Direct. As conexões ficam em Marketing › Integrações.</p>
        </div>
        <div role="tablist" aria-label="Instagram" className="rt-ig-seg">
          {([["posts", "Publicações", Images], ["automations", "Automações", MessageCircle]] as const).map(([k, nome, Icone]) => (
            <button key={k} type="button" role="tab" aria-selected={sub === k} onClick={() => setSub(k)}>
              {sub === k && <motion.span layoutId="rt-ig-ativa" aria-hidden className="lc-selecao absolute inset-0 rounded-full" transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 36 }} />}
              <Icone size={15} className="relative" /><span className="relative">{nome}</span>
            </button>
          ))}
        </div>
      </div>
      <InstagramStudio embedded initialTab={sub} />
    </div>
  );
}
