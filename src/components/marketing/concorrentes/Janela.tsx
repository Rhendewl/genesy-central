"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useModalOpen } from "@/hooks/useModalOpen";

/** Espaço do teclado e altura visível: no iPhone o teclado cobre o que é fixo embaixo, sem mudar a altura da tela. */
function useAreaVisivel(ligado: boolean) {
  const [area, setArea] = useState<{ teclado: number; alto: number } | null>(null);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!ligado || !vv) return;
    const medir = () => {
      const teclado = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
      setArea({ teclado: teclado > 80 ? teclado : 0, alto: Math.round(vv.height) });
    };
    medir();
    vv.addEventListener("resize", medir);
    vv.addEventListener("scroll", medir);
    return () => { vv.removeEventListener("resize", medir); vv.removeEventListener("scroll", medir); setArea(null); };
  }, [ligado]);
  return area;
}

/**
 * Janela da tela de concorrentes. No celular é uma folha presa embaixo, de ponta a ponta, que sobe junto
 * com o teclado; no computador, um cartão no centro. O corpo rola por dentro e o rodapé fica sempre à vista.
 */
export function Janela({ aberta, onFechar, titulo, cabecalho, rodape, largura = 460, travada = false, children }: { aberta: boolean; onFechar: () => void; titulo: string; cabecalho?: ReactNode; rodape?: ReactNode; largura?: number; travada?: boolean; children: ReactNode }) {
  useModalOpen(aberta);
  const area = useAreaVisivel(aberta);
  const medidas = { "--cc-largura": `${largura}px`, ...(area ? { "--cc-teclado": `${area.teclado}px`, "--cc-alto": `${area.alto}px` } : {}) } as CSSProperties;
  return (
    <Dialog.Root open={aberta} onOpenChange={(abre) => { if (!abre && !travada) onFechar(); }}>
      <Dialog.Portal>
        <Dialog.Backdrop className="lc-modal-backdrop cc-fundo" />
        <Dialog.Popup className="inicio cc-janela" style={medidas} data-teclado={area?.teclado ? "" : undefined}>
          <header className="cc-janela-topo">
            {cabecalho ? <><Dialog.Title className="sr-only">{titulo}</Dialog.Title>{cabecalho}</> : <Dialog.Title className="cc-janela-titulo">{titulo}</Dialog.Title>}
            <Dialog.Close className="cc-redondo" aria-label="Fechar" disabled={travada}><X size={18} /></Dialog.Close>
          </header>
          <div className="cc-janela-corpo">{children}</div>
          {rodape && <footer className="cc-janela-rodape">{rodape}</footer>}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
