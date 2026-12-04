"use client";

import { useMemo } from "react";
import type { CSSProperties } from "react";
import { FlaskConical, RotateCcw, Users } from "lucide-react";
import { coresEtiqueta, LIMITE_ESPECTADORES, normalizarCor, serieAudiencia, validarAudiencia, type AudienciaSimulada, type IntensidadeVariacao } from "@/lib/aovivo/audiencia";
import { ContadorEspectadores } from "../ContadorSimulado";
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

// Variáveis da sala pública (aovivo.css) para a prévia da etiqueta no painel.
const VARS_SALA: Record<"claro" | "escuro", CSSProperties> = {
  claro: { "--av-bg": "#ffffff", "--av-surface": "#f6f7f9", "--av-text": "#0f172a", "--av-muted": "#5b6474", "--av-border": "#e4e6eb" } as CSSProperties,
  escuro: { "--av-bg": "#0e1117", "--av-surface": "#171b24", "--av-text": "#e8eaee", "--av-muted": "#9aa3b2", "--av-border": "#2a3140" } as CSSProperties,
};

function SeletorCor({ rotulo, valor, padrao, onChange }: { rotulo: string; valor: string | null; padrao: string; onChange: (cor: string | null) => void }) {
  return (
    <div className="flex items-center gap-2">
      <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[var(--border)]" style={{ background: valor ?? padrao }} title={`Escolher ${rotulo.toLowerCase()}`}>
        <input type="color" aria-label={rotulo} value={valor ?? padrao} onChange={(e) => onChange(normalizarCor(e.target.value))} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      <div className="min-w-0 flex-1">
        <span className="block text-[11px] text-[var(--muted-foreground)]">{rotulo}</span>
        <input
          className="w-full bg-transparent text-xs uppercase tabular-nums text-[var(--text-title)] outline-none placeholder:normal-case placeholder:text-[var(--muted-foreground)]"
          value={valor ?? ""}
          placeholder="Padrão"
          maxLength={7}
          onChange={(e) => {
            const v = e.target.value.trim();
            if (!v) onChange(null);
            else {
              const cor = normalizarCor(v.startsWith("#") ? v : `#${v}`);
              if (cor) onChange(cor);
            }
          }}
        />
      </div>
      {valor && (
        <button type="button" onClick={() => onChange(null)} className="rounded-md p-1 text-[var(--muted-foreground)] hover:text-[var(--text-title)]" title="Voltar ao padrão" aria-label={`Voltar ${rotulo.toLowerCase()} ao padrão`}>
          <RotateCcw size={13} />
        </button>
      )}
    </div>
  );
}

/** Cores da etiqueta "Simulado" por tema, com prévia igual à sala. */
function CoresEtiquetaEditor({ cfg, onChange }: { cfg: AudienciaSimulada; onChange: (parcial: Partial<AudienciaSimulada>) => void }) {
  const temas = [
    { tema: "claro" as const, titulo: "Tema claro", fundo: "cor_tag_claro" as const, texto: "cor_texto_claro" as const },
    { tema: "escuro" as const, titulo: "Tema escuro", fundo: "cor_tag_escuro" as const, texto: "cor_texto_escuro" as const },
  ];
  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium text-[var(--muted-foreground)]">
        Cor da etiqueta<span className="ml-1 font-normal opacity-70">· o texto “Simulado” continua sempre visível</span>
      </span>
      <div className="grid gap-3 sm:grid-cols-2">
        {temas.map((t) => {
          const cores = coresEtiqueta(cfg, t.tema);
          const vars = VARS_SALA[t.tema] as Record<string, string>;
          return (
            <div key={t.tema} className="space-y-3 rounded-xl border border-[var(--border)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[var(--text-title)]">{t.titulo}</span>
              </div>
              <div className="flex h-12 items-center justify-center rounded-lg" style={{ ...VARS_SALA[t.tema], background: vars["--av-bg"], border: `1px solid ${vars["--av-border"]}` }}>
                <span className="mr-2 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-white">● Ao vivo</span>
                <ContadorEspectadores valor={1284} cfg={cfg} tema={t.tema} />
              </div>
              <SeletorCor rotulo="Fundo" valor={cfg[t.fundo]} padrao={vars["--av-bg"]} onChange={(cor) => onChange({ [t.fundo]: cor })} />
              <SeletorCor rotulo="Texto" valor={cfg[t.texto]} padrao={cores.texto} onChange={(cor) => onChange({ [t.texto]: cor })} />
              {cores.ajustado && <p className="text-[11px] leading-4 text-amber-500">Pouco contraste com o fundo: a sala vai usar {cores.texto === "#ffffff" ? "branco" : "preto"} no texto.</p>}
            </div>
          );
        })}
      </div>
    </div>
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
        <div className="-mx-3 grid lg:grid-cols-2 lg:gap-x-8">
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
          <div className="grid gap-x-8 gap-y-6 border-t border-[var(--border)] pt-5 lg:grid-cols-2">
            <div className="space-y-4">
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

            <CoresEtiquetaEditor cfg={cfg} onChange={onChange} />
          </div>
        )}
      </div>
    </Bloco>
  );
}
