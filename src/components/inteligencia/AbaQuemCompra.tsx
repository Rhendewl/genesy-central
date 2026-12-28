"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import type { PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import { chaveLugar } from "@/lib/inteligencia/campos-venda";
import { PERFIS, type PerfilId } from "@/lib/inteligencia/perfis";
import { ListaContagem } from "./AbaOQueVende";
import type { RespostaPilar } from "@/lib/inteligencia/respostas";
import { Briefcase, Crown, Home, KeyRound, type LucideIcon } from "lucide-react";
import { Barra, COR_PILAR, Card, ComoLer, Fonte, Porque, Resposta, Titulo, brl, pct } from "./ui";

const ICONE_PERFIL: Record<PerfilId, LucideIcon> = { investidor: Briefcase, alto_padrao: Crown, familia: Home, primeiro_imovel: KeyRound };

export function AbaQuemCompra({ dados, resposta, perfil, onPerfil, onVerBairro, onAbordar }: {
  dados: PacoteInteligencia;
  resposta: RespostaPilar;
  perfil: PerfilId;
  onPerfil: (id: PerfilId) => void;
  onVerBairro: (chave: string) => void;
  onAbordar: () => void;
}) {
  const { mercado, vgv, trafego } = dados;
  const fora = mercado.destaques.find((d) => d.metrica === "compradores_fora_pb_alto_padrao");
  const mcmv = mercado.participacoes.find((p) => p.metrica === "participacao_programa" && p.dimensao === "mcmv");
  const exterior = trafego.porPublico.find((p) => p.chave === "exterior");
  const brasil = trafego.porPublico.find((p) => p.chave === "brasil");
  const origemFora = vgv.origem.filter((o) => o.chave !== "paraiba").reduce((s, o) => s + o.pct, 0);
  const sel = PERFIS.find((p) => p.id === perfil) ?? PERFIS[0];
  // Peso do perfil nas vendas do VGV, quando há dados
  const vendasPerfil = vgv.comDados ? vgv.porFinalidade.filter((f) => sel.finalidades.includes(f.chave)).reduce((s, f) => s + f.pct, 0) : null;
  const minCusto = Math.min(exterior?.custo ?? Infinity, brasil?.custo ?? Infinity);
  const larguraCusto = (c: number | null | undefined) => (c ? (minCusto / c) * 100 : 4);

  return (
    <div className="flex flex-col gap-4">
      <Resposta cor={COR_PILAR.quem} pergunta={resposta.pergunta} resposta={resposta.frase} numeros={resposta.numeros} acao={resposta.acao}
        rodape={fora || mcmv ? `${fora ? `Alto padrão: ${fora.fonte}, ${fora.periodo}.` : ""} ${mcmv ? `MCMV: ${mcmv.fonte}, ${mcmv.periodo}.` : ""}${exterior ? ` Público exterior: ${exterior.resultados} leads em ${dados.dias} dias.` : ""}` : undefined} />

      <div>
        <h2 className="text-base font-semibold" style={{ color: "var(--text-title)" }}>Os 4 compradores de João Pessoa</h2>
        <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>Cada perfil compra um produto diferente, por um motivo diferente. Escolha um para ver o que ele compra, por quê e onde procurar.</p>
      </div>
      <div role="group" aria-label="Perfis de comprador" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {PERFIS.map((p) => {
          const on = p.id === perfil;
          return (
            <motion.button key={p.id} type="button" aria-pressed={on} onClick={() => onPerfil(p.id)} animate={{ y: on ? -3 : 0 }} whileHover={{ y: -2 }}
              className="relative flex min-h-24 flex-col items-start gap-1 overflow-hidden rounded-2xl border p-4 text-left transition-colors"
              style={{ borderColor: on ? p.cor : "var(--glass-border)", background: on ? `radial-gradient(120% 90% at 0% 0%, color-mix(in srgb, ${p.cor} 22%, transparent), transparent 65%), var(--glass-bg-soft)` : "var(--glass-bg-soft)", boxShadow: on ? `0 14px 30px -20px ${p.cor}` : undefined }}>
              <span className="mb-1 flex items-center gap-2 text-[11px] font-semibold" style={{ color: p.cor }}>
                {(() => { const I = ICONE_PERFIL[p.id]; return <span className="grid h-7 w-7 place-items-center rounded-lg" style={{ background: on ? p.cor : `color-mix(in srgb, ${p.cor} 15%, transparent)`, color: on ? "#000" : p.cor }}><I size={14} /></span>; })()}
                {p.etiqueta}
              </span>
              <span className="text-[15px] font-bold" style={{ color: "var(--text-title)" }}>{p.nome}</span>
              <span className="text-xs" style={{ color: "var(--text-body)" }}>{p.quem}</span>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={sel.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
          <Card destaque={sel.cor} aria-label={`Perfil ${sel.nome}`}>
            <div className="flex flex-wrap gap-4">
              <div className="grid min-w-0 flex-[2_1_420px] gap-3 sm:grid-cols-2">
                {sel.itens.map((i) => (
                  <div key={i.k} className="flex flex-col gap-1 rounded-xl border p-3.5" style={{ borderColor: "var(--border)" }}>
                    <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{i.k}</span>
                    <span className="text-sm leading-snug" style={{ color: "var(--text-title)" }}>{i.v}</span>
                  </div>
                ))}
              </div>
              <div className="flex min-w-0 flex-[1_1_280px] flex-col gap-3">
                <Porque titulo="Por que compra" cor={sel.cor}>{sel.porque}</Porque>
                {vendasPerfil !== null && <Fonte>Nas vendas do VGV, {pct(vendasPerfil)} compraram para {sel.finalidades.includes("morar") ? "morar" : "investir"}.</Fonte>}
                <div className="flex flex-col gap-2">
                  <span className="text-xs" style={{ color: "var(--muted-foreground)" }}>Bairros para olhar no mapa</span>
                  <div className="flex flex-wrap gap-1.5">
                    {sel.bairros.map((b) => (
                      <button key={b} type="button" onClick={() => onVerBairro(chaveLugar(b))} className="min-h-9 rounded-xl border px-3 text-xs font-medium transition-colors hover:bg-[var(--hover)]" style={{ borderColor: "var(--border)", color: "var(--text-title)" }}>{b} →</button>
                    ))}
                  </div>
                </div>
                <button type="button" onClick={onAbordar} className="lc-btn self-start px-4 py-2.5 text-xs font-semibold">Como abordar esse comprador →</button>
              </div>
            </div>
          </Card>
        </motion.div>
      </AnimatePresence>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <Titulo titulo="Quem responde aos anúncios" sub={`Quanto custa cada lead de formulário por público, últimos ${dados.dias} dias. Barra maior = lead mais barato.`} />
          {exterior || brasil ? (
            <>
              {exterior && <Barra rotulo="Público exterior" valor={`${brl(exterior.custo)} · ${exterior.resultados} leads`} largura={larguraCusto(exterior.custo)} cor="#a3e635" />}
              {brasil && <Barra rotulo="Público Brasil" valor={`${brl(brasil.custo)} · ${brasil.resultados} leads`} largura={larguraCusto(brasil.custo)} cor="#27a3ff" delay={0.05} />}
              <ComoLer>Público lido pelo nome da campanha; remarketing e público misto ficam de fora. Lead não é comprador: a origem preenchida no VGV mostra se o interesse vira venda.</ComoLer>
            </>
          ) : <Fonte>Sem campanhas de formulário no período.</Fonte>}
        </Card>
        {vgv.comDados ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <ListaContagem titulo="Origem do comprador" itens={vgv.origem} cor={COR_PILAR.quem} />
            <ListaContagem titulo="Estados de origem" itens={vgv.porUf} cor={COR_PILAR.quem} />
            <ListaContagem titulo="Para que comprou" itens={vgv.porFinalidade} cor={COR_PILAR.quem} />
            <ListaContagem titulo="Forma de pagamento" itens={vgv.porPagamento} cor={COR_PILAR.quem} />
          </div>
        ) : (
          <Card style={{ borderStyle: "dashed" }}>
            <Titulo titulo="Quem comprou dos nossos clientes" sub="Origem, idade, finalidade e pagamento de cada venda do VGV, somados entre os clientes" />
            <Fonte>Os campos novos do cadastro de venda e do formulário público começam a preencher esta parte na próxima venda registrada.</Fonte>
            <Link href="/clientes?tab=vgv" className="lc-btn self-start px-4 py-2 text-xs">Abrir o VGV</Link>
          </Card>
        )}
      </div>
      <Fonte>Perfis montados com dados públicos (Creci 360°, FipeZAP, IVV, imprensa local) e a prática da Genesy.{vgv.idadeMedia ? ` Idade média dos compradores no VGV: ${vgv.idadeMedia} anos.` : ""}</Fonte>
    </div>
  );
}
