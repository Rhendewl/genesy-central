"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { Segmented } from "@/components/ui/FormControls";
import type { LinhaCusto, PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import { GANCHOS, PERFIS, type PerfilId } from "@/lib/inteligencia/perfis";
import { ListaContagem } from "./AbaOQueVende";
import { Barra, Card, Fonte, Kpi, Porque, Selo, Titulo, brl, num } from "./ui";
import { useContagem } from "./useContagem";

export function AbaComoVender({ dados, perfil, onPerfil }: { dados: PacoteInteligencia; perfil: PerfilId; onPerfil: (id: PerfilId) => void }) {
  const [objetivo, setObjetivo] = useState<"formulario" | "conversa">("formulario");
  const { trafego, vgv, dias } = dados;
  const investimento = useContagem(trafego.investimento);
  const total = useContagem(trafego.leads + trafego.conversas);
  const sel = PERFIS.find((p) => p.id === perfil) ?? PERFIS[0];
  const linhas: LinhaCusto[] = objetivo === "formulario" ? trafego.porFormato : trafego.campanhasConversa;
  const max = Math.max(1, ...linhas.map((l) => l.custo ?? 0));
  const melhor = linhas[0];
  const segundo = linhas[1];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi rotulo="Investimento" valor={brl(investimento, 0)} nota={`Contas conectadas, ${dias} dias`} />
        <Kpi rotulo="Leads e conversas" valor={num(Math.round(total))} nota="Formulário e direct" />
        <Kpi rotulo="Custo médio" valor={brl(trafego.custoPorLead)} nota="Todos os objetivos" />
        <Kpi rotulo="Leads de anúncio no CRM" valor={trafego.leadsNoCrm == null ? "—" : num(trafego.leadsNoCrm)} nota={trafego.leadsNoCrm === 0 ? "Sem isso não há custo por venda" : "Com campanha identificada"} tom={trafego.leadsNoCrm === 0 ? "alerta" : undefined} />
      </div>

      <div className="flex flex-wrap items-stretch gap-4">
        <Card className="flex-[1_1_440px]" aria-label="Resultado por formato">
          <Titulo
            titulo={objetivo === "formulario" ? (melhor && segundo ? `${melhor.rotulo} traz o lead de formulário mais barato` : "Custo por lead por formato") : "Campanhas que abrem conversa mais barato"}
            sub={`Últimos ${dias} dias`}
            direita={<Segmented size="sm" aria-label="Objetivo" value={objetivo} onChange={setObjetivo} options={[{ value: "formulario", label: "Formulário" }, { value: "conversa", label: "Conversa no direct" }]} />}
          />
          <AnimatePresence mode="wait">
            <motion.div key={objetivo} className="flex flex-col gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              {linhas.length ? linhas.map((l, i) => (
                <Barra key={l.chave} rotulo={l.rotulo} valor={brl(l.custo)} largura={((l.custo ?? 0) / max) * 100} delay={i * 0.05}
                  cor={i === 0 ? "#27a3ff" : "color-mix(in srgb, var(--text-title) 25%, transparent)"}
                  nota={`${l.resultados} ${objetivo === "formulario" ? "leads" : "conversas"} · ${brl(l.gasto, 0)} investidos${l.resultados < 30 ? " · poucos dados para concluir" : ""}`} />
              )) : <Fonte>{objetivo === "formulario" ? "Sem anúncios de formulário com formato identificado no período. O formato vem do sync de anúncios da Meta." : "Sem campanhas de conversa com pelo menos 5 conversas no período."}</Fonte>}
              <Fonte>{objetivo === "formulario" ? "Custo por lead de formulário, por formato do anúncio." : "Custo por conversa iniciada. Conversa não é lead qualificado: compare só dentro deste objetivo."}{trafego.direct.custo != null && objetivo === "formulario" ? ` Conversa no direct, no geral: ${brl(trafego.direct.custo)} (${trafego.direct.resultados} conversas).` : ""}</Fonte>
            </motion.div>
          </AnimatePresence>
        </Card>

        <Card className="flex-[1_1_440px]" aria-label="Leitura automática dos criativos">
          <Titulo titulo="Ganchos que mais trazem leads" sub="Só entra no ranking gancho com pelo menos 30 leads" direita={<Selo>Próxima etapa: leitura dos criativos</Selo>} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-[13px]">
              <thead><tr style={{ color: "var(--muted-foreground)" }}>
                <th scope="col" className="w-[26%] pb-2 text-left text-[11px] font-medium">Gancho</th>
                <th scope="col" className="w-[50%] pb-2 text-left text-[11px] font-medium">Como aparece no criativo</th>
                <th scope="col" className="w-[12%] pb-2 text-right text-[11px] font-medium">Leads</th>
                <th scope="col" className="w-[12%] pb-2 text-right text-[11px] font-medium">CPL</th>
              </tr></thead>
              <tbody>
                {GANCHOS.map((g) => (
                  <tr key={g.nome} className="border-t" style={{ borderColor: "var(--border)" }}>
                    <th scope="row" className="py-2.5 text-left font-medium" style={{ color: "var(--text-title)" }}>{g.nome}</th>
                    <td className="py-2.5" style={{ color: "var(--text-body)" }}>{g.exemplo}</td>
                    <td className="py-2.5 text-right" style={{ color: "var(--muted-foreground)" }}>—</td>
                    <td className="py-2.5 text-right" style={{ color: "var(--muted-foreground)" }}>—</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Fonte>A plataforma vai ler o texto de cada criativo (headline, preço, chamada) e a fala dos primeiros segundos dos vídeos, e classificar o gancho sozinha.</Fonte>
        </Card>
      </div>

      <Card style={{ borderTop: `3px solid ${sel.cor}` }} aria-label="Como abordar">
        <Titulo
          titulo={`Como abordar: ${sel.nome}`} sub="Do anúncio ao primeiro contato"
          direita={<Segmented size="sm" aria-label="Perfil" value={perfil} onChange={onPerfil} options={PERFIS.map((p) => ({ value: p.id, label: p.nome }))} />}
        />
        <AnimatePresence mode="wait">
          <motion.div key={sel.id} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
            {sel.passos.map((p, i) => (
              <div key={p.k} className="flex flex-col gap-1.5 rounded-xl border p-3.5" style={{ borderColor: "var(--border)" }}>
                <span className="flex items-center gap-2 text-[11px]" style={{ color: "var(--muted-foreground)" }}>
                  <span className="grid h-5 w-5 place-items-center rounded-full text-[10px] font-bold" style={{ background: "var(--choice-active-bg)", color: "var(--text-title)" }}>{i + 1}</span>{p.k}
                </span>
                <span className="text-sm leading-snug" style={{ color: "var(--text-title)" }}>{p.v}</span>
              </div>
            ))}
          </motion.div>
        </AnimatePresence>
        <Porque>{sel.porqueAbordar}{sel.id === "investidor" && trafego.porPublico.find((p) => p.chave === "exterior")?.custo != null ? ` O público de fora gerou lead a ${brl(trafego.porPublico.find((p) => p.chave === "exterior")!.custo)} nos últimos ${dias} dias.` : ""}</Porque>
      </Card>

      {vgv.comDados > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          <ListaContagem titulo="Por onde os compradores chegaram (VGV)" itens={vgv.porCanal} />
          <ListaContagem titulo="O que mais pesou na decisão (VGV)" itens={vgv.porMotivo} />
        </div>
      )}
    </div>
  );
}
