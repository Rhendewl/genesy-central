"use client";

import { useEffect, useState } from "react";
import { ClipboardPaste, Loader2 } from "lucide-react";
import { competitorUsernameInput } from "@/lib/marketing/competitor-domain";
import { Avatar } from "./Avatar";
import { Janela } from "./Janela";

export function AdicionarPerfil({ aberta, conectado, ocupado, erro, onFechar, onAdicionar, onMudar }: { aberta: boolean; conectado: boolean; ocupado: boolean; erro: string; onFechar: () => void; onAdicionar: (username: string) => void; onMudar: () => void }) {
  const [texto, setTexto] = useState("");
  const [podeColar, setPodeColar] = useState(false);
  useEffect(() => { if (aberta) { setTexto(""); setPodeColar(typeof navigator.clipboard?.readText === "function"); } }, [aberta]);
  let arroba = "";
  try { arroba = competitorUsernameInput(texto); } catch { /* ainda digitando */ }
  const colar = async () => { try { setTexto((await navigator.clipboard.readText()).trim().slice(0, 512)); onMudar(); } catch { setPodeColar(false); } };
  return (
    <Janela
      aberta={aberta}
      onFechar={onFechar}
      travada={ocupado}
      titulo="Adicionar perfil"
      rodape={
        <button type="submit" form="cc-adicionar" className="cc-botao cc-prata cc-largo" disabled={!arroba || ocupado}>
          {ocupado && <Loader2 size={17} className="animate-spin" />}{ocupado ? "Buscando no Instagram" : conectado ? "Adicionar e coletar" : "Adicionar"}
        </button>
      }
    >
      <form id="cc-adicionar" className="cc-adicionar" onSubmit={(e) => { e.preventDefault(); if (arroba && !ocupado) onAdicionar(texto); }}>
        <label htmlFor="cc-arroba">@ ou link do perfil no Instagram</label>
        <div className="cc-campo">
          <input id="cc-arroba" autoFocus value={texto} disabled={ocupado} maxLength={512} placeholder="@concorrente" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} enterKeyHint="go" aria-describedby="cc-ajuda" onChange={(e) => { setTexto(e.target.value); onMudar(); }} />
          {podeColar && !texto && <button type="button" onClick={() => void colar()}><ClipboardPaste size={16} /> Colar</button>}
        </div>
        {arroba && <div className="cc-previa"><Avatar perfil={{ username: arroba }} tamanho={44} /><p><b>@{arroba}</b><span>{conectado ? "A primeira coleta sai agora" : "A coleta começa quando uma conta for conectada"}</span></p></div>}
        {erro && <p role="alert" className="cc-erro">{erro}</p>}
        <p id="cc-ajuda" className="cc-suave">Funciona com contas profissionais públicas. Depois da primeira, a coleta é diária.</p>
      </form>
    </Janela>
  );
}
