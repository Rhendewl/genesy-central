"use client";

import { motion } from "framer-motion";
import { useGideonDockStore } from "@/store/gideon-dock";
import { LenteDeVidro } from "@/components/layout/LenteDeVidro";
import { GideonOrb } from "./GideonOrb";
import "./gideon.css";

/** O Gideon dentro do dock, igual no computador e no celular. Só pulsa ao se oferecer para ler os dados. */
export function GideonNoDock({ tamanho, antes }: { tamanho: number; antes?: () => void }) {
  const gideon = useGideonDockStore(s => s.gideon);
  const avisos = gideon?.avisos ?? 0;
  return (
    <>
      {gideon?.aceso && <span className="gideon-pulso" aria-hidden="true" />}
      <LenteDeVidro tamanho={tamanho} />
      <motion.button
        type="button"
        className="gideon-vidro gideon-botao"
        whileHover={{ scale: 1.05 }}
        whileTap={{ scale: 0.94 }}
        aria-label={avisos > 0 ? `Gideon: ${avisos} notificações novas` : "Abrir Gideon"}
        onClick={() => { antes?.(); gideon?.alternar(); }}
      >
        <GideonOrb variante="botao" size={tamanho} pensando={gideon?.pensando} style={{ display: "block" }} />
      </motion.button>
      {avisos > 0 && <span className="gideon-selo" style={{ background: gideon?.urgente ? "#ef4444" : "#f59e0b" }} aria-hidden="true">{avisos > 9 ? "9+" : avisos}</span>}
    </>
  );
}
