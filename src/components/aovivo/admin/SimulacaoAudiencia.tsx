"use client";

import { useMemo } from "react";
import { FlaskConical, Users } from "lucide-react";
import { LIMITE_ESPECTADORES, serieAudiencia, validarAudiencia, type AudienciaSimulada, type IntensidadeVariacao } from "@/lib/aovivo/audiencia";
import { Bloco, LinhaOpcao, Segmentos } from "./ui";

const campo = "lc-form-control h-10 w-full rounded-xl px-3 text-sm tabular-nums";

function CampoNumero({ rotulo, dica, valor, onChange, sufixo }: { rotulo: string; dica?: string; valor: number; onChange: (n: number) => void; sufixo?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
        {rotulo}
        {dica && <span className="ml-1 font-normal opacity-70">· {dica}</span>}
      </span>
      <div className="relative">
        <input
          className={campo}
          inputMode="numeric"
          value={valor ? String(valor) : ""}
          placeholder="0"
          onChange={(e) => {
            const n = Number(e.target.value.replace(/\D/g, "").slice(0, 6));
            onChange(Math.min(LIMITE_ESPECTADORES, Number.isFinite(n) ? n : 0));
          }}
        />
        {sufixo && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--muted-foreground)]">{sufixo}</span>}
      </div>
    </label>
  );
}

/** Desenho da curva que a sala vai mostrar (mesma função do contador). */
function PreviaCurva({ cfg, semente, duracaoSeg }: { cfg: AudienciaSimulada; semente: string; duracaoSeg: number }) {
  const serie = useMemo(() => serieAudiencia(cfg, semente, duracaoSeg, 180), [cfg, semente, duracaoSeg]);
  const L = 320;
  const A = 96;
  const topo = Math.max(1, cfg.pico);
  const x = (i: number) => (i / (serie.length - 1)) * L;
  const y = (v: number) => A - 6 - (v / topo) * (A - 14);
  const linha = serie.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.valor).toFixed(1)}`).join(" ");
  const area = `${linha} L${L},${A} L0,${A} Z`;
  const minutos = Math.round(serie[serie.length - 1].seg / 60);
  return (
    <div className="rounded-xl border border-[var(--border)] p-3">
      <div className="mb-2 flex items-center justify-between text-[11px] text-[var(--muted-foreground)]">
        <span className="inline-flex items-center gap-1.5">
          <Users size={12} /> Prévia da audiência
        </span>
        <span>a forma muda um pouco a cada transmissão</span>
      </div>
      <svg viewBox={`0 0 ${L} ${A}`} className="h-24 w-full" preserveAspectRatio="none" role="img" aria-label={`Curva simulada de ${cfg.inicial} a ${cfg.final} espectadores, com pico de ${cfg.pico}`}>
        <line x1="0" x2={L} y1={y(cfg.pico)} y2={y(cfg.pico)} stroke="var(--muted-foreground)" strokeDasharray="3 4" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity="0.6" />
        <line x1="0" x2={L} y1={y(cfg.minimo)} y2={y(cfg.minimo)} stroke="var(--muted-foreground)" strokeDasharray="3 4" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity="0.6" />
        <path d={area} fill="var(--text-title)" opacity="0.07" />
        <path d={linha} fill="none" stroke="var(--text-title)" strokeWidth="1.6" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex justify-between text-[10px] tabular-nums text-[var(--muted-foreground)]">
        <span>início</span>
        <span>
          pico {cfg.pico.toLocaleString("pt-BR")} · mínimo {cfg.minimo.toLocaleString("pt-BR")}
        </span>
        <span>{minutos} min</span>
      </div>
    </div>
  );
}

export function SimulacaoAudiencia({
  eventoId,
  demonstracao,
  cfg,
  duracaoTransmissaoSeg,
  onDemonstracao,
  onChange,
}: {
  eventoId: string;
  demonstracao: boolean;
  cfg: AudienciaSimulada;
  /** Duração da próxima transmissão (ou do vídeo), usada quando a duração fica em branco. */
  duracaoTransmissaoSeg: number;
  onDemonstracao: (v: boolean) => void;
  onChange: (parcial: Partial<AudienciaSimulada>) => void;
}) {
  const problema = cfg.ativo ? validarAudiencia(cfg) : null;
  const minutosTransmissao = Math.max(1, Math.round(duracaoTransmissaoSeg / 60));

  return (
    <Bloco
      titulo="Simulação de audiência"
      descricao="Para apresentar a plataforma em um evento fictício. O contador aparece na sala ao lado do selo ao vivo, sempre marcado como simulado, e nunca entra nos resultados."
      acao={demonstracao ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-[var(--border)] px-2.5 py-1 text-[11px] text-[var(--muted-foreground)]"><FlaskConical size={12} /> Demonstração</span> : undefined}
    >
      <div className="space-y-4">
        <div className="-mx-3">
          <LinhaOpcao
            titulo="Modo de demonstração"
            descricao="Evento para apresentar a plataforma. CRM, WhatsApp, pixel e webhook de vendas continuam funcionando, para captar clientes."
            ligado={demonstracao}
            onChange={(v) => {
              onDemonstracao(v);
              if (!v && cfg.ativo) onChange({ ativo: false });
            }}
          />
          <LinhaOpcao
            titulo="Ativar simulação"
            descricao={demonstracao ? "Mostra o contador de espectadores simulados na sala." : "Disponível só no modo de demonstração."}
            ligado={demonstracao && cfg.ativo}
            desativado={!demonstracao}
            onChange={(v) => onChange({ ativo: v })}
          />
        </div>

        {demonstracao && cfg.ativo && (
          <div className="space-y-4 border-t border-[var(--border)] pt-4">
            <div className="grid grid-cols-2 gap-3">
              <CampoNumero rotulo="Espectadores iniciais" dica="no começo" valor={cfg.inicial} onChange={(n) => onChange({ inicial: n })} />
              <CampoNumero rotulo="Pico máximo" dica="nunca passa" valor={cfg.pico} onChange={(n) => onChange({ pico: Math.max(1, n) })} />
              <CampoNumero rotulo="Limite mínimo" dica="nunca fica abaixo" valor={cfg.minimo} onChange={(n) => onChange({ minimo: n })} />
              <CampoNumero rotulo="Retenção final" dica="no encerramento" valor={cfg.final} onChange={(n) => onChange({ final: n })} />
            </div>

            <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">Intensidade de variação</span>
                <Segmentos<IntensidadeVariacao>
                  valor={cfg.intensidade}
                  opcoes={[
                    { valor: "baixa", rotulo: "Baixa" },
                    { valor: "moderada", rotulo: "Moderada" },
                    { valor: "alta", rotulo: "Alta" },
                  ]}
                  onChange={(v) => onChange({ intensidade: v })}
                />
              </div>
              <div className="w-40">
                <CampoNumero
                  rotulo="Duração do evento"
                  dica={cfg.duracao_min ? undefined : `vazio = ${minutosTransmissao} min`}
                  valor={cfg.duracao_min}
                  sufixo="min"
                  onChange={(n) => onChange({ duracao_min: Math.min(360, n) })}
                />
              </div>
            </div>

            {problema ? (
              <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-500">{problema}</p>
            ) : (
              <PreviaCurva cfg={cfg} semente={`previa-${eventoId}`} duracaoSeg={duracaoTransmissaoSeg} />
            )}
            <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">
              O número é calculado a partir do horário de início da transmissão: todos os aparelhos veem o mesmo valor e atualizar a página não reinicia a contagem.
            </p>
          </div>
        )}
      </div>
    </Bloco>
  );
}
