"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { rotuloSessao } from "@/lib/aovivo/agenda";
import { situacaoSessao, type SessaoNumeros } from "./api";

export function SessoesTab({ sessoes, proximas }: { sessoes: SessaoNumeros[]; proximas: string[] }) {
  const comInscritos = new Set(sessoes.map((s) => s.inicio && new Date(s.inicio).toISOString()));
  const abertasSemInscritos = proximas.filter((p) => !comInscritos.has(p));
  const agora = Date.now();

  return (
    <div className="lc-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-b border-[var(--border)] text-left text-xs text-[var(--muted-foreground)]">
              <th className="px-5 py-3 font-medium">Sessão</th>
              <th className="px-3 py-3 font-medium">Situação</th>
              <th className="px-3 py-3 font-medium">Inscritos</th>
              <th className="px-3 py-3 font-medium">Entraram</th>
              <th className="px-3 py-3 font-medium">Na sala agora</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {[...sessoes]
              .sort((a, b) => b.inicio.localeCompare(a.inicio))
              .map((s) => {
                const sit = situacaoSessao(s.inicio, s.fim, agora);
                return (
                  <tr key={s.id} className="border-b border-[var(--border)] last:border-0">
                    <td className="px-5 py-3 font-medium text-[var(--text-title)]">{rotuloSessao(s.inicio, agora)}</td>
                    <td className="px-3 py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold" style={{ color: sit.cor }}>
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: sit.cor }} />
                        {sit.rotulo}
                      </span>
                    </td>
                    <td className="px-3 py-3 tabular-nums">{s.inscritos}</td>
                    <td className="px-3 py-3 tabular-nums">{s.entraram}</td>
                    <td className="px-3 py-3 tabular-nums">{sit.rotulo === "No ar" ? s.presentes : "—"}</td>
                    <td className="px-5 py-3 text-right">
                      <Link href={`/ao-vivo/sessao/${s.id}`}>
                        <Button variant={sit.rotulo === "No ar" ? "default" : "outline"} size="sm">
                          {sit.rotulo === "Encerrada" ? "Ver chat e perguntas" : "Sala de controle"}
                        </Button>
                      </Link>
                    </td>
                  </tr>
                );
              })}
            {abertasSemInscritos.map((p) => (
              <tr key={p} className="border-b border-[var(--border)] last:border-0">
                <td className="px-5 py-3 text-[var(--muted-foreground)]">{rotuloSessao(p, agora)}</td>
                <td className="px-3 py-3 text-xs text-[var(--muted-foreground)]" colSpan={5}>
                  Aberta para inscrição, ninguém inscrito ainda
                </td>
              </tr>
            ))}
            {sessoes.length === 0 && abertasSemInscritos.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-xs text-[var(--muted-foreground)]">
                  Nenhuma sessão. Publique o evento e confira a agenda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
