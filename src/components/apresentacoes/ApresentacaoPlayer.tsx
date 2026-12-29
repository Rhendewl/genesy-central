"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DADOS_VAZIOS, deckDe, DIAG_VAZIO } from "@/lib/apresentacoes/calc";
import { ApEngine } from "@/lib/apresentacoes/engine";
import type { ApDados, ApDiag, ApEdicoes, ApModelo, ApPremissas, Apresentacao } from "@/lib/apresentacoes/types";
import { apApi, copiarLink, enviarImagem } from "./api";
import { AlinhamentoModal, type AlinhamentoSalvar } from "./AlinhamentoModal";
import { FichaModal, type FichaMidias } from "./FichaModal";
import { InstitucionalModal, type InstitucionalExtra } from "./InstitucionalModal";
import "./apresentacoes.css";
import "./alinhamento.css";
import "./institucional.css";
import "./mova.css";
import { movaFontes } from "@/lib/apresentacoes/fontes-mova";

const DADOS_EXEMPLO: ApDados = { ...DADOS_VAZIOS, cliente: "Nome do cliente", decisor: "Decisor", mensal: 3500, desconto: 15 };

/** Respostas de exemplo para ver os slides do alinhamento comercial no modelo. */
const DIAG_EXEMPLO_ALINHAMENTO: ApDiag = { ...DIAG_VAZIO, alCorretores: 8, alQualidade: 6.2, alR5: 2, alR30: 3, alR2h: 2, alRmais: 1, alMsg: 6, alLig: 2 };

interface Estado {
  dados: ApDados;
  diag: ApDiag;
  edicoes: ApEdicoes;
  premissas: ApPremissas;
}

/** Palco em tela cheia: uma apresentação ou (tipo "modelo") a edição de um modelo. */
export function ApresentacaoPlayer({ id, tipo = "apresentacao" }: { id: string; tipo?: "apresentacao" | "modelo" | "publico" }) {
  const modelo = tipo === "modelo";
  const publico = tipo === "publico";
  const router = useRouter();
  const host = useRef<HTMLDivElement>(null);
  const engine = useRef<ApEngine | null>(null);
  const estado = useRef<Estado | null>(null);
  const sujo = useRef<{ edicoes: boolean; diag: boolean }>({ edicoes: false, diag: false });
  const timer = useRef<number>(0);
  const fila = useRef<Promise<void>>(Promise.resolve());
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [ficha, setFicha] = useState(false);
  const [fichaAl, setFichaAl] = useState(false);
  const [fichaInst, setFichaInst] = useState<false | "institucional" | "mova">(false);
  const [fichaDiag, setFichaDiag] = useState<ApDiag>(DIAG_VAZIO);
  const [fichaDados, setFichaDados] = useState<ApDados>(DADOS_VAZIOS);
  const [fichaPrem, setFichaPrem] = useState<ApPremissas | null>(null);

  const status = (t: string) => engine.current?.setSaveStatus(t);

  const salvarAgora = useCallback(() => {
    window.clearTimeout(timer.current);
    const s = estado.current;
    if (publico || !s || (!sujo.current.edicoes && !sujo.current.diag)) return fila.current;
    const partes = { ...sujo.current };
    sujo.current = { edicoes: false, diag: false };
    const corpo = modelo
      ? partes.edicoes
        ? { edicoes: s.edicoes }
        : null
      : { ...(partes.edicoes ? { edicoes: s.edicoes } : {}), ...(partes.diag ? { diag: s.diag } : {}) };
    if (!corpo) return fila.current;
    status("Salvando…");
    fila.current = fila.current.then(async () => {
      try {
        await apApi(modelo ? `/modelos/${id}` : `/${id}`, "PATCH", corpo);
        status("Salvo");
      } catch (e) {
        if (partes.edicoes) sujo.current.edicoes = true;
        if (partes.diag) sujo.current.diag = true;
        status("Não salvou");
        toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
      }
    });
    return fila.current;
  }, [id, modelo, publico]);

  // Carregar
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        if (publico) {
          const resp = await fetch(`/api/public/apresentacoes/${id}`, { cache: "no-store" });
          const r = (await resp.json().catch(() => ({}))) as { apresentacao?: Apresentacao; premissas?: ApPremissas; error?: string };
          if (!resp.ok || !r.apresentacao || !r.premissas) throw new Error(r.error ?? "Esta apresentação não está disponível.");
          estado.current = { dados: r.apresentacao.dados, diag: r.apresentacao.diag, edicoes: r.apresentacao.edicoes, premissas: r.premissas };
        } else if (modelo) {
          const r = await apApi<{ modelo: ApModelo; premissas: ApPremissas }>(`/modelos/${id}`);
          const diag = deckDe(r.modelo.edicoes) === "alinhamento" ? { ...DIAG_EXEMPLO_ALINHAMENTO } : { ...DIAG_VAZIO };
          estado.current = { dados: { ...DADOS_EXEMPLO, social: r.modelo.social }, diag, edicoes: r.modelo.edicoes, premissas: r.premissas };
        } else {
          const r = await apApi<{ apresentacao: Apresentacao; premissas: ApPremissas }>(`/${id}`);
          estado.current = { dados: r.apresentacao.dados, diag: r.apresentacao.diag, edicoes: r.apresentacao.edicoes, premissas: r.premissas };
        }
        if (vivo) setCarregado(true);
      } catch (e) {
        if (vivo) setErro(e instanceof Error ? e.message : "Não foi possível abrir a apresentação");
      }
    })();
    return () => {
      vivo = false;
    };
  }, [id, modelo, publico]);

  // Montar o palco
  useEffect(() => {
    if (!carregado || !host.current || !estado.current) return;
    const s = estado.current;
    const eng = new ApEngine(host.current, {
      modo: publico ? "publico" : modelo ? "modelo" : "apresentacao",
      dados: s.dados,
      diag: s.diag,
      edicoes: s.edicoes,
      premissas: s.premissas,
      onChange: (parte) => {
        sujo.current[parte] = true;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void salvarAgora(), 900);
        engine.current?.setSaveStatus("Alterações não salvas");
      },
      onUpload: enviarImagem,
      onHome: async () => {
        await salvarAgora();
        router.push("/apresentacoes");
      },
      onDados: () => {
        const deck = deckDe(s.edicoes);
        if (!modelo && (deck === "institucional" || deck === "mova")) {
          setFichaDados(s.dados);
          setFichaInst(deck);
          return;
        }
        if (!modelo && deckDe(s.edicoes) === "alinhamento") {
          setFichaDados(s.dados);
          setFichaDiag({ ...s.diag });
          setFichaAl(true);
          return;
        }
        setFichaDados(s.dados);
        setFichaPrem(s.premissas);
        setFicha(true);
      },
      onOferta: async (dados) => {
        s.dados = dados;
        try {
          await apApi(`/${id}`, "PATCH", { dados });
          engine.current?.setSaveStatus("Salvo");
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Não foi possível salvar a condição");
        }
      },
      onPdf: async () => {
        const id = toast.loading("Gerando o PDF…");
        try {
          await salvarAgora();
          const entrada = { dados: s.dados, diag: s.diag, edicoes: s.edicoes, premissas: s.premissas };
          if (deckDe(s.edicoes) === "alinhamento") {
            const { baixarPdfAlinhamento } = await import("@/lib/apresentacoes/pdf-alinhamento");
            await baixarPdfAlinhamento(entrada);
          } else {
            const { baixarPdfApresentacao } = await import("@/lib/apresentacoes/pdf");
            await baixarPdfApresentacao(entrada);
          }
          toast.success("PDF baixado", { id });
        } catch (e) {
          toast.error(e instanceof Error ? e.message : "Não foi possível gerar o PDF", { id });
        }
      },
      onLink: publico || modelo ? undefined : () => void copiarLink(id),
      onSalvarModelo: modelo || publico
        ? undefined
        : async () => {
            try {
              let alvo = s.dados.modeloId;
              let nome = "";
              const lista = await apApi<{ modelos: ApModelo[] }>("/modelo");
              const deck = deckDe(s.edicoes);
              const doTipo = lista.modelos.filter((x) => x.deck === deck);
              const m = doTipo.find((x) => x.id === alvo) ?? doTipo[0];
              if (!m) throw new Error("Nenhum modelo encontrado");
              alvo = m.id;
              nome = m.nome;
              await apApi(`/modelos/${alvo}`, "PATCH", { edicoes: s.edicoes });
              toast.success(`Textos, fotos e imagens desta apresentação viraram o modelo "${nome}".`);
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Não foi possível salvar o modelo");
            }
          },
    });
    engine.current = eng;
    (host.current.querySelector(".ap-root") as HTMLElement | null)?.focus();
    const antesDeSair = (e: BeforeUnloadEvent) => {
      if (sujo.current.edicoes || sujo.current.diag) {
        void salvarAgora();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", antesDeSair);
    return () => {
      window.removeEventListener("beforeunload", antesDeSair);
      void salvarAgora();
      eng.destroy();
      engine.current = null;
    };
  }, [carregado, modelo, publico, router, salvarAgora]);

  async function salvarFicha(dados: ApDados, premissas: ApPremissas | null, midias: FichaMidias | null) {
    const s = estado.current;
    if (!s) return;
    if (premissas) {
      await apApi("/modelo", "PUT", { premissas });
      s.premissas = premissas;
      engine.current?.setPremissas(premissas);
    }
    if (!modelo) {
      await apApi(`/${id}`, "PATCH", { dados });
      s.dados = dados;
      engine.current?.setDados(dados);
      // As fotos do Instagram entram pelas edições (salvas pelo próprio engine).
      if (midias) engine.current?.setMidias(midias.social.length ? { capa: midias.capa, social: midias.social } : { capa: midias.capa });
    }
    setFicha(false);
    toast.success("Dados atualizados");
  }

  async function salvarAlinhamento(r: AlinhamentoSalvar) {
    const s = estado.current;
    if (!s) return;
    await apApi(`/${id}`, "PATCH", { dados: r.dados, diag: r.diag });
    s.dados = r.dados;
    engine.current?.setDados(r.dados);
    engine.current?.setDiag(r.diag);
    if (Object.keys(r.textos).length) engine.current?.setTextos(r.textos);
    setFichaAl(false);
    toast.success("Dados atualizados");
  }

  async function salvarInstitucional(nome: string, extra: InstitucionalExtra) {
    const s = estado.current;
    if (!s) return;
    const dados = { ...s.dados, cliente: nome, decisor: nome, instagram: extra.instagram };
    await apApi(`/${id}`, "PATCH", { dados });
    s.dados = dados;
    engine.current?.setDados(dados);
    // Fotos da capa entram pelas edições (salvas pelo próprio engine); [] volta ao G da Genesy.
    if (extra.capa) engine.current?.setMidias({ capa: extra.capa });
    setFichaInst(false);
  }

  if (erro) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[#050607] p-6 text-[#e6e9ec]">
        <div className="lc-card max-w-md p-8 text-center text-sm">
          <p>{erro}</p>
          {!publico && (
            <button type="button" className="mt-4 underline" onClick={() => router.push("/apresentacoes")}>
              Voltar para apresentações
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <>
      <div ref={host} className={movaFontes} />
      {!carregado && <div className="fixed inset-0 z-[200] grid place-items-center bg-[#050607] text-sm text-[#7c878e]">Abrindo apresentação…</div>}
      <InstitucionalModal open={!!fichaInst} modo="editar" variante={fichaInst || "institucional"} nome={fichaDados?.cliente} instagram={fichaDados?.instagram} onClose={() => setFichaInst(false)} onSalvar={salvarInstitucional} />
      <AlinhamentoModal open={fichaAl} modo="editar" dados={fichaDados} diag={fichaDiag} onClose={() => setFichaAl(false)} onSalvar={salvarAlinhamento} />
      {fichaPrem && (
        <FichaModal
          open={ficha}
          modo={modelo ? "premissas" : "editar"}
          deck={estado.current ? deckDe(estado.current.edicoes) : "proposta"}
          dados={fichaDados}
          premissas={fichaPrem}
          onClose={() => setFicha(false)}
          onSalvar={salvarFicha}
        />
      )}
    </>
  );
}
