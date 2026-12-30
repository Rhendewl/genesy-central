"use client";

import { createPortal } from "react-dom";
import { useModalOpen } from "@/hooks/useModalOpen";
import { TeleprompterPalco } from "./TeleprompterPalco";

/** Teleprompter aberto pela pauta ("Gravar agora"): o mesmo palco da aba, já em tela inteira. */
export function Teleprompter({ titulo, texto, pautaId, onFechar, onGravei }: { titulo: string; texto: string; pautaId?: string; onFechar: () => void; onGravei?: () => void }) {
  useModalOpen(true);
  if (typeof document === "undefined") return null;
  return createPortal(
    <TeleprompterPalco sempreCheio roteiros={[{ id: pautaId ?? "pauta", titulo, texto, pautaId: onGravei ? pautaId ?? "pauta" : undefined }]} onFechar={onFechar} onGravei={onGravei ? () => onGravei() : undefined} />,
    document.body,
  );
}
