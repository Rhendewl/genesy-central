"use client";

import { useEffect, useState } from "react";
import { AtSign, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { lerPerfilInstagram } from "@/lib/apresentacoes/instagram";
import { buscarInstagram, LINK_RECONECTAR_IG, type IgResultado } from "@/lib/apresentacoes/instagram-cliente";

const TEXTOS = {
  institucional: {
    novo: "Nova apresentação institucional",
    sub: "Quem é a Genesy, inteligência imobiliária, casos e resultados. Sem proposta nem preço.",
    rotulo: "Cliente ou pessoa",
    exemplo: "Ex.: Vivem Imobiliária ou Ana Souza",
    falta: "Informe o nome do cliente ou da pessoa.",
  },
  mova: {
    novo: "Nova apresentação do Mova",
    sub: "Lavie, João Pessoa, conceito, lazer, plantas e a condição de entrada. O nome aparece na capa e o primeiro nome no fechamento.",
    rotulo: "Nome do cliente",
    exemplo: "Ex.: Ana Souza",
    falta: "Informe o nome do cliente.",
  },
};

/**
 * O que salvar além do nome. instagram: perfil sem @ ("" sem Instagram).
 * capa: fotos novas da espiral; [] tira as fotos (volta o G da Genesy); null não mexe.
 */
export interface InstitucionalExtra {
  instagram: string;
  capa: string[] | null;
}

/** Apresentações que só pedem o nome de quem vai assistir: institucional e Mova (a institucional aceita o Instagram para a capa). */
export function InstitucionalModal({
  open,
  modo,
  variante = "institucional",
  nome: nomeInicial,
  instagram: instagramInicial,
  onClose,
  onSalvar,
}: {
  open: boolean;
  modo: "novo" | "editar";
  variante?: keyof typeof TEXTOS;
  nome?: string;
  instagram?: string;
  onClose: () => void;
  onSalvar: (nome: string, extra: InstitucionalExtra) => Promise<void>;
}) {
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [igTxt, setIgTxt] = useState("");
  const [ig, setIg] = useState<IgResultado | null>(null);
  const [igBuscando, setIgBuscando] = useState(false);
  const [igErro, setIgErro] = useState<{ msg: string; reconectar: boolean } | null>(null);
  const comInstagram = variante === "institucional";

  useEffect(() => {
    if (!open) return;
    setNome(nomeInicial ?? "");
    setIgTxt(instagramInicial ? `@${instagramInicial}` : "");
    setIg(null);
    setIgErro(null);
  }, [open, nomeInicial, instagramInicial]);

  if (!open) return null;
  const tx = TEXTOS[variante];

  async function buscarFotos(): Promise<IgResultado | null> {
    const perfil = lerPerfilInstagram(igTxt);
    if (!perfil) {
      setIgErro({ msg: "Cole o @ ou o link do perfil, por exemplo @exaltimoveis.", reconectar: false });
      return null;
    }
    setIgBuscando(true);
    setIgErro(null);
    try {
      const r = await buscarInstagram(perfil);
      setIg(r);
      setIgTxt(`@${r.perfil}`);
      return r;
    } catch (err) {
      const e = err as Error & { motivo?: string };
      setIgErro({ msg: e.message, reconectar: e.motivo === "reconectar" });
      return null;
    } finally {
      setIgBuscando(false);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) return toast.error(tx.falta);
    setSalvando(true);
    try {
      let extra: InstitucionalExtra = { instagram: instagramInicial ?? "", capa: null };
      if (comInstagram) {
        const perfil = lerPerfilInstagram(igTxt);
        if (!perfil) {
          // Campo vazio: sem Instagram. Se havia fotos, a capa volta ao G da Genesy.
          extra = { instagram: "", capa: instagramInicial ? [] : null };
        } else if (ig && ig.perfil === perfil) {
          extra = { instagram: ig.perfil, capa: ig.capa };
        } else if (perfil === instagramInicial) {
          extra = { instagram: perfil, capa: null };
        } else {
          // Perfil novo ainda não buscado: busca agora; se falhar, salva sem as fotos.
          const fotos = await buscarFotos();
          if (!fotos) toast.warning("Salvo sem as fotos do Instagram.");
          extra = { instagram: fotos?.perfil ?? perfil, capa: fotos ? fotos.capa : null };
        }
      }
      await onSalvar(nome.trim(), extra);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div
      data-ap-modal
      className="lc-modal-backdrop fixed inset-0 z-[300] flex items-end justify-center p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form onSubmit={salvar} className="lc-modal-panel w-full max-w-md overflow-hidden rounded-t-2xl text-[var(--text-title)] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">{modo === "novo" ? tx.novo : comInstagram ? "Dados da apresentação" : "Nome na apresentação"}</h2>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{tx.sub}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-col gap-5 px-5 py-5">
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">{tx.rotulo}</span>
            <input
              autoFocus
              className="lc-form-control h-10 w-full rounded-xl px-3 text-sm"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder={tx.exemplo}
              maxLength={80}
            />
          </label>
          {comInstagram && (
            <div>
              <span className="mb-1.5 block text-xs font-semibold">Instagram do cliente (opcional)</span>
              <div className="flex gap-2">
                <input
                  className="lc-form-control h-10 w-full rounded-xl px-3 text-sm"
                  value={igTxt}
                  onChange={(e) => {
                    setIgTxt(e.target.value);
                    setIgErro(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void buscarFotos();
                    }
                  }}
                  placeholder="@perfil ou link do Instagram"
                />
                <Button type="button" variant="outline" className="h-10 shrink-0 px-3.5" icon={igBuscando ? <Loader2 className="animate-spin" /> : <AtSign />} onClick={() => void buscarFotos()} disabled={igBuscando}>
                  {ig ? "Buscar de novo" : "Buscar fotos"}
                </Button>
              </div>
              <span className="mt-1.5 block text-[11px] leading-4 text-[var(--muted-foreground)]">
                Até 7 fotos do perfil entram na capa, em espiral. Sem Instagram, a capa fica com a logomarca da Genesy.
              </span>
              {ig && ig.capa.length > 0 && (
                <div className="mt-3 flex gap-1.5">
                  {ig.capa.slice(0, 7).map((u) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={u} src={u} alt="" className="h-12 w-10 rounded-md object-cover" />
                  ))}
                </div>
              )}
              {ig && ig.capa.length < 3 && (
                <p className="mt-2 text-[11px] leading-4 text-[var(--muted-foreground)]">O perfil trouxe menos de 3 fotos: a capa continua com a logomarca da Genesy.</p>
              )}
              {igErro && (
                <p className="mt-2 rounded-xl border border-[rgba(255,92,92,.35)] bg-[rgba(255,92,92,.08)] px-3 py-2 text-xs leading-5">
                  {igErro.msg}
                  {igErro.reconectar && (
                    <>
                      {" "}
                      <a href={LINK_RECONECTAR_IG} className="font-semibold underline">
                        Reconectar a Meta com o Instagram
                      </a>
                    </>
                  )}
                </p>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={salvando}>
            {modo === "novo" ? "Criar e apresentar" : "Salvar"}
          </Button>
        </div>
      </form>
    </div>
  );
}
