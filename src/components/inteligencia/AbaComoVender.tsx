"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { LayoutGrid, MessageCircle } from "lucide-react";
import { Segmented } from "@/components/ui/FormControls";
import type { LinhaCusto, PacoteInteligencia } from "@/lib/inteligencia/agregacao";
import { PERFIS, type PerfilId } from "@/lib/inteligencia/perfis";
import type { RespostaPilar } from "@/lib/inteligencia/respostas";
import { ListaContagem } from "./AbaOQueVende";
import { PainelCriativos } from "./PainelCriativos";
import { Barra, COR_PILAR, Card, ComoLer, Fonte, Icone, Kpi, Porque, Resposta, Titulo, brl, num } from "./ui";
import { useContagem } from "./useContagem";

export function AbaComoVender({ dados, resposta, perfil, onPerfil, onAtualizar }: {
  dados: PacoteInteligencia;
  resposta: RespostaPilar;
  perfil: PerfilId;
  onPerfil: (id: PerfilId) => void;
  onAtualizar: () => Promise<void> | void;
}) {
  const [objetivo, setObjetivo] = useState<"formulario" | "conversa">("formulario");
  const { trafego, vgv, dias, criativos } = dados;
  const investimento = useContagem(trafego.investimento);
  const total = useContagem(trafego.leads + trafego.conversas);
  const sel = PERFIS.find((p) => p.id === perfil) ?? PERFIS[0];
  const linhas: LinhaCusto[] = objetivo === "formulario" ? trafego.porFormato : trafego.campanhasConversa;
  const min = Math.min(...linhas.map((l) => l.custo ?? Infinity));
  const melhor = linhas[0];
  const segundo = linhas[1];

  return (
    <div className="flex flex-col gap-4">
      <Resposta cor={COR_PILAR.como} pergunta={resposta.pergunta} resposta={resposta.frase} numeros={resposta.numeros} acao={resposta.acao} />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi rotulo="Investimento" valor={brl(investimento, 0)} nota={`Contas conectadas, últimos ${dias} dias`} />
        <Kpi rotulo="Leads e conversas" valor={num(Math.round(total))} nota="Formulários + conversas no direct" />
        <Kpi cor={COR_PILAR.como} rotulo="Custo médio" valor={brl(trafego.custoPorLead)} nota="Investimento ÷ leads e conversas" />
        <Kpi rotulo="Leads de anúncio no CRM" valor={trafego.leadsNoCrm == null ? "—" : num(trafego.leadsNoCrm)} nota={trafego.leadsNoCrm === 0 ? "Sem isso não há custo por venda" : "Com campanha identificada"} tom={trafego.leadsNoCrm === 0 ? "alerta" : undefined} />
      </div>

      <PainelCriativos resumo={criativos} onAtualizar={onAtualizar} />

      <div className="grid items-stretch gap-4 lg:grid-cols-2">
        <Card aria-label="Resultado por formato">
          <Titulo
            icone={<Icone cor={COR_PILAR.como}>{objetivo === "formulario" ? <LayoutGrid size={15} /> : <MessageCircle size={15} />}</Icone>}
            titulo={objetivo === "formulario" ? (melhor && segundo ? `${melhor.rotulo} traz o lead mais barato` : "Custo por lead por formato") : "Campanhas que abrem conversa mais barato"}
            sub={`Últimos ${dias} dias. Barra maior = resultado mais barato.`}
            direita={<Segmented size="sm" aria-label="Objetivo" value={objetivo} onChange={setObjetivo} options={[{ value: "formulario", label: "Formulário" }, { value: "conversa", label: "Direct" }]} />}
          />
          <AnimatePresence mode="wait">
            <motion.div key={objetivo} className="flex flex-col gap-3" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              {linhas.length ? linhas.map((l, i) => (
                <Barra key={l.chave} rotulo={l.rotulo} valor={brl(l.custo)} largura={l.custo ? (min / l.custo) * 100 : 4} delay={i * 0.05}
                  cor={COR_PILAR.como} apagada={i > 0}
                  nota={`${l.resultados} ${objetivo === "formulario" ? "leads" : "conversas"} · ${brl(l.gasto, 0)} investidos${l.resultados < 30 ? " · poucos dados para concluir" : ""}`} />
              )) : <Fonte>{objetivo === "formulario" ? "Sem anúncios de formulário com formato identificado no período. O formato vem do sync de anúncios da Meta." : "Sem campanhas de conversa com pelo menos 5 conversas no período."}</Fonte>}
              <ComoLer>{objetivo === "formulario" ? "Custo por lead de formulário, por formato do anúncio." : "Custo por conversa iniciada. Conversa não é lead qualificado: compare só dentro deste objetivo."}{trafego.direct.custo != null && objetivo === "formulario" ? ` Conversa no direct, no geral: ${brl(trafego.direct.custo)} (${trafego.direct.resultados} conversas).` : ""}</ComoLer>
            </motion.div>
          </AnimatePresence>
        </Card>

        <Card destaque={sel.cor} aria-label="Como abordar">
          <Titulo titulo={`Como abordar: ${sel.nome}`} sub="Do anúncio ao primeiro contato, passo a passo"
            direita={<Segmented size="sm" aria-label="Perfil" value={perfil} onChange={onPerfil} options={PERFIS.map((p) => ({ value: p.id, label: p.etiqueta }))} />} />
          <AnimatePresence mode="wait">
            <motion.ol key={sel.id} className="relative flex flex-col gap-2.5" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
              {sel.passos.map((p, i) => (
                <li key={p.k} className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-bold" style={{ background: i === 0 ? sel.cor : `color-mix(in srgb, ${sel.cor} 16%, transparent)`, color: i === 0 ? "#000" : sel.cor }}>{i + 1}</span>
                  <div className="flex min-w-0 flex-col">
                    <span className="text-[11px]" style={{ color: "var(--muted-foreground)" }}>{p.k}</span>
                    <span className="text-[13px] leading-snug" style={{ color: "var(--text-title)" }}>{p.v}</span>
                  </div>
                </li>
              ))}
            </motion.ol>
          </AnimatePresence>
          <Porque cor={sel.cor}>{sel.porqueAbordar}{sel.id === "investidor" && trafego.porPublico.find((p) => p.chave === "exterior")?.custo != null ? ` O público de fora gerou lead a ${brl(trafego.porPublico.find((p) => p.chave === "exterior")!.custo)} nos últimos ${dias} dias.` : ""}</Porque>
        </Card>
      </div>

      {vgv.comDados > 0 && (
        <div className="grid gap-3 lg:grid-cols-2">
          <ListaContagem titulo="Por onde os compradores chegaram (VGV)" itens={vgv.porCanal} cor={COR_PILAR.como} />
          <ListaContagem titulo="O que mais pesou na decisão (VGV)" itens={vgv.porMotivo} cor={COR_PILAR.como} />
        </div>
      )}
    </div>
  );
}
