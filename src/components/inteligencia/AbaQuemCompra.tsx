"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import type { PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import { chaveLugar } from "@/lib/inteligencia/campos-venda";
import { PERFIS, type PerfilId } from "@/lib/inteligencia/perfis";
import { ListaContagem } from "./AbaOQueVende";
import { Barra, Card, Fonte, Kpi, Porque, Titulo, brl, pct } from "./ui";

export function AbaQuemCompra({ dados, perfil, onPerfil, onVerBairro, onAbordar }: {
  dados: PacoteInteligencia;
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
  const maxCusto = Math.max(exterior?.custo ?? 0, brasil?.custo ?? 0, 1);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi rotulo="Compras acima de R$ 3 mi" valor={fora ? pct(fora.valor) : "—"} nota={fora ? `por quem não mora na Paraíba (${fora.periodo})` : undefined} />
        <Kpi rotulo="Unidades do Minha Casa, Minha Vida" valor={mcmv ? pct(mcmv.valor) : "—"} nota={mcmv ? `das vendas na Paraíba, ${mcmv.periodo}` : undefined} />
        <Kpi rotulo="Compradores de fora da PB (VGV)" valor={vgv.origem.length ? pct(origemFora) : "—"} nota={vgv.origem.length ? "vendas dos clientes, 12 meses" : "aparece com os campos novos do VGV"} />
        <Kpi rotulo="Leads do público exterior" valor={exterior ? String(exterior.resultados) : "—"} nota={exterior ? `últimos ${dados.dias} dias, formulário` : "nenhuma campanha para o exterior no período"} />
      </div>

      <div>
        <h2 className="text-base font-semibold" style={{ color: "var(--text-title)" }}>Os 4 compradores de João Pessoa</h2>
        <p className="text-xs" style={{ color: "var(--muted-foreground)" }}>Escolha um perfil. O VGV dos clientes mostra o peso real de cada um.</p>
      </div>
      <div role="group" aria-label="Perfis de comprador" className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {PERFIS.map((p) => {
          const on = p.id === perfil;
          return (
            <motion.button key={p.id} type="button" aria-pressed={on} onClick={() => onPerfil(p.id)} animate={{ y: on ? -3 : 0 }} whileHover={{ y: -2 }}
              className="flex min-h-24 flex-col items-start gap-1 rounded-2xl border p-4 text-left transition-colors"
              style={{ borderColor: on ? p.cor : "var(--glass-border)", background: on ? "color-mix(in srgb, var(--text-title) 7%, transparent)" : "var(--glass-bg-soft)" }}>
              <span className="text-[11px] font-semibold" style={{ color: p.cor }}>{p.etiqueta}</span>
              <span className="text-[15px] font-bold" style={{ color: "var(--text-title)" }}>{p.nome}</span>
              <span className="text-xs" style={{ color: "var(--text-body)" }}>{p.quem}</span>
            </motion.button>
          );
        })}
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={sel.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25 }}>
          <Card style={{ borderTop: `3px solid ${sel.cor}` }} aria-label={`Perfil ${sel.nome}`}>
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
                <Porque titulo="Por que compra">{sel.porque}</Porque>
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
          <Titulo titulo="Quem responde aos anúncios" sub={`Custo por lead de formulário, últimos ${dados.dias} dias, contas conectadas`} />
          {exterior || brasil ? (
            <>
              {exterior && <Barra rotulo="Público exterior" valor={`${brl(exterior.custo)} · ${exterior.resultados} leads`} largura={((exterior.custo ?? 0) / maxCusto) * 100} />}
              {brasil && <Barra rotulo="Público Brasil" valor={`${brl(brasil.custo)} · ${brasil.resultados} leads`} largura={((brasil.custo ?? 0) / maxCusto) * 100} cor="color-mix(in srgb, var(--text-title) 25%, transparent)" delay={0.05} />}
              <Fonte>Público lido pelo nome da campanha; remarketing e público misto ficam de fora. Lead não é comprador: o campo de origem do VGV mostra se o interesse vira venda.</Fonte>
            </>
          ) : <Fonte>Sem campanhas de formulário no período.</Fonte>}
        </Card>
        {vgv.comDados ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <ListaContagem titulo="Origem do comprador" itens={vgv.origem} />
            <ListaContagem titulo="Estados de origem" itens={vgv.porUf} />
            <ListaContagem titulo="Para que comprou" itens={vgv.porFinalidade} />
            <ListaContagem titulo="Forma de pagamento" itens={vgv.porPagamento} />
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
