"use client";

import { Link2, Unplug } from "lucide-react";
import { Janela } from "./Janela";

export type ContaDeConsulta = { id: string; username: string; name: string | null; profile_picture_url: string | null; status: "connected" | "error"; last_error: string | null; expired: boolean; last_used_at: string | null };
export type Discovery = { configured: boolean; source: "connection" | "server" | null; loginAvailable: boolean; account: ContaDeConsulta | null };
const CONECTAR = "/api/marketing/competitors/connect";

/** Aparece só quando a coleta está parada por falta de conta. Com tudo certo, a tela não gasta espaço com isso. */
export function AvisoDeConexao({ discovery, isAdmin }: { discovery?: Discovery; isAdmin: boolean }) {
  const conta = discovery?.account ?? null, volta = conta && (conta.status === "error" || conta.expired);
  return (
    <div className="cc-aviso">
      <p>
        <b>{volta ? `Reconecte @${conta.username} para voltar a coletar` : "Conecte uma conta do Instagram para coletar"}</b>
        <span>{volta ? (conta.expired ? "O acesso desta conta venceu." : conta.last_error ?? "A Meta recusou o acesso salvo.") : !isAdmin ? "Peça a um administrador para conectar." : discovery?.loginAvailable ? "Qualquer conta profissional serve. Ela só faz as consultas." : "O login da Meta ainda não foi ativado no servidor."}</span>
      </p>
      {isAdmin && discovery?.loginAvailable && <a className="cc-botao cc-prata" href={CONECTAR}><Link2 size={16} /> {volta ? "Reconectar" : "Conectar conta"}</a>}
    </div>
  );
}

export function JanelaDaConexao({ aberta, discovery, perfis, ocupado, onFechar, onDesconectar }: { aberta: boolean; discovery?: Discovery; perfis: number; ocupado: boolean; onFechar: () => void; onDesconectar: (id: string) => void }) {
  const conta = discovery?.source === "connection" ? discovery.account : null;
  return (
    <Janela aberta={aberta} onFechar={onFechar} titulo="Coleta" travada={ocupado}>
      <dl className="cc-dados">
        <div><dt>Conta que consulta</dt><dd>{conta ? `@${conta.username}` : discovery?.configured ? "Configurada no servidor" : "Nenhuma"}</dd></div>
        <div><dt>Perfis acompanhados</dt><dd>{perfis} de 20</dd></div>
        <div><dt>Frequência</dt><dd>Uma vez por dia, até 50 posts recentes</dd></div>
      </dl>
      {(discovery?.loginAvailable || conta) && <div className="cc-par">
        {discovery?.loginAvailable && <a className="cc-botao" href={CONECTAR}><Link2 size={16} /> {conta ? "Trocar conta" : "Conectar conta"}</a>}
        {conta && <button type="button" className="cc-botao cc-perigo" disabled={ocupado} onClick={() => onDesconectar(conta.id)}><Unplug size={16} /> Desconectar</button>}
      </div>}
    </Janela>
  );
}
