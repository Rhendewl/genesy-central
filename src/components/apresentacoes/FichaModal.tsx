"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AtSign, ImagePlus, Loader2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  brl,
  calcularInvestimento,
  DADOS_VAZIOS,
  fmtNum,
  lerNumeroBR,
  PREMISSAS_PADRAO,
  PREMISSAS_ROTULOS,
} from "@/lib/apresentacoes/calc";
import { lerPerfilInstagram } from "@/lib/apresentacoes/instagram";
import type { ApDados, ApDeck, ApModelo, ApPremissas } from "@/lib/apresentacoes/types";
import { enviarImagem } from "./api";

const input = "lc-form-control h-10 w-full rounded-xl px-3 text-sm";

function Campo({ label, hint, children, full }: { label: string; hint?: string; children: React.ReactNode; full?: boolean }) {
  return (
    <label className={`block ${full ? "sm:col-span-2" : ""}`}>
      <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] leading-4 text-[var(--muted-foreground)]">{hint}</span>}
    </label>
  );
}

export type FichaModo = "novo" | "editar" | "premissas";

/** Fotos trazidas do Instagram na ficha: capa (3) e grade de social media (9). */
export type FichaMidias = { capa: string[]; social: string[] };

interface IgResultado {
  perfil: string;
  avatar: string | null;
  capa: string[];
  social: string[];
}

const LINK_RECONECTAR = `/api/meta/auth?ig=1&return_to=${encodeURIComponent("/marketing/trafego")}`;

/** Logo raster pesado vira WebP de até 800px (mantém transparência). SVG e arquivos leves sobem como estão. */
async function reduzirLogo(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size < 300_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const s = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * s);
    c.height = Math.round(bmp.height * s);
    (c.getContext("2d") as CanvasRenderingContext2D).drawImage(bmp, 0, 0, c.width, c.height);
    const b = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.9));
    return b && b.size < file.size ? b : file;
  } catch {
    return file;
  }
}

async function buscarInstagram(perfil: string): Promise<IgResultado> {
  const res = await fetch("/api/apresentacoes/instagram", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ perfil }),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: string;
    motivo?: string;
    username?: string;
    avatar?: string | null;
    capa?: string[];
    social?: string[];
  };
  if (!res.ok) {
    const e = new Error(json.error ?? "Não foi possível buscar o Instagram") as Error & { motivo?: string };
    e.motivo = json.motivo;
    throw e;
  }
  return { perfil: json.username ?? perfil, avatar: json.avatar ?? null, capa: json.capa ?? [], social: json.social ?? [] };
}

export function FichaModal({
  open,
  modo,
  dados,
  premissas,
  modelos,
  deck: deckFixo,
  onClose,
  onSalvar,
}: {
  open: boolean;
  modo: FichaModo;
  /** Tipo da apresentação em edição (na criação vem do modelo escolhido). */
  deck?: ApDeck;
  dados?: ApDados;
  premissas: ApPremissas;
  /** Modelos para escolher ao criar uma apresentação. */
  modelos?: ApModelo[];
  onClose: () => void;
  /** premissas só vem preenchido quando mudou; midias, quando o Instagram foi buscado nesta ficha. */
  onSalvar: (dados: ApDados, premissas: ApPremissas | null, midias: FichaMidias | null) => Promise<void>;
}) {
  const [d, setD] = useState<ApDados>(dados ?? DADOS_VAZIOS);
  const [mensalTxt, setMensalTxt] = useState("");
  const [p, setP] = useState<ApPremissas>(premissas);
  const [premMudou, setPremMudou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [enviandoLogo, setEnviandoLogo] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [logoPrevia, setLogoPrevia] = useState<string | null>(null);
  const [igTxt, setIgTxt] = useState("");
  const [ig, setIg] = useState<IgResultado | null>(null);
  const [igBuscando, setIgBuscando] = useState(false);
  const [igErro, setIgErro] = useState<{ msg: string; reconectar: boolean } | null>(null);

  useEffect(() => {
    if (!open) return;
    const primeiro = modelos?.[0];
    const base = dados ?? { ...DADOS_VAZIOS, modeloId: primeiro?.id ?? null, social: primeiro?.social ?? false };
    setD(base);
    setMensalTxt(base.mensal ? fmtNum(base.mensal, 2) : "");
    setP(premissas);
    setPremMudou(false);
    setIgTxt(base.instagram ? `@${base.instagram}` : "");
    setIg(null);
    setIgErro(null);
  }, [open, dados, premissas, modelos]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const inv = useMemo(() => calcularInvestimento(d), [d]);
  if (!open) return null;

  // Alinhamento comercial: sem proposta (investimento, social media, Instagram e premissas ficam de fora).
  const alinhamento = (modo === "novo" ? modelos?.find((m) => m.id === d.modeloId)?.deck : deckFixo) === "alinhamento";
  const modelosProposta = (modelos ?? []).filter((m) => m.deck !== "alinhamento");
  const modelosAlinhamento = (modelos ?? []).filter((m) => m.deck === "alinhamento");

  const set = <K extends keyof ApDados>(k: K, v: ApDados[K]) => setD((atual) => ({ ...atual, [k]: v }));

  async function enviarLogo(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("Envie uma imagem (PNG, SVG, JPG ou WebP).");
    // Aparece na hora; a versão do servidor entra quando termina de subir.
    const local = URL.createObjectURL(file);
    setLogoPrevia(local);
    setEnviandoLogo(true);
    try {
      const arquivo = await reduzirLogo(file);
      set("logo", await enviarImagem(arquivo, arquivo === file ? file.name : file.name.replace(/\.[a-z0-9]+$/i, "") + ".webp"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível enviar o logo");
    } finally {
      setEnviandoLogo(false);
      setLogoPrevia(null);
      window.setTimeout(() => URL.revokeObjectURL(local), 1000);
    }
  }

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
    if (modo !== "premissas" && !d.cliente.trim()) return toast.error("Informe o nome do cliente.");
    setSalvando(true);
    try {
      let dadosFinais: ApDados = { ...d, cliente: d.cliente.trim(), mensal: lerNumeroBR(mensalTxt) ?? 0 };
      let fotos = ig;
      if (modo !== "premissas") {
        const perfil = lerPerfilInstagram(igTxt);
        // Perfil novo e ainda não buscado: busca agora; se falhar, salva sem as fotos.
        if (perfil && perfil !== ig?.perfil && perfil !== d.instagram) {
          fotos = await buscarFotos();
          if (!fotos) toast.warning("Dados salvos sem as fotos do Instagram.");
        }
        dadosFinais = {
          ...dadosFinais,
          instagram: fotos?.perfil ?? perfil ?? "",
          avatar: fotos ? fotos.avatar : perfil ? dadosFinais.avatar : null,
        };
      }
      await onSalvar(dadosFinais, premMudou ? p : null, fotos ? { capa: fotos.capa, social: fotos.social } : null);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  const titulo = modo === "novo" ? "Nova apresentação" : modo === "editar" ? "Dados da apresentação" : "Premissas do diagnóstico";

  return (
    <div
      data-ap-modal
      className="lc-modal-backdrop fixed inset-0 z-[300] flex items-end justify-center p-0 sm:items-center sm:p-4"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form onSubmit={salvar} className="lc-modal-panel flex max-h-[94dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl text-[var(--text-title)] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">{titulo}</h2>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
              {modo === "premissas"
                ? "Usadas no cálculo de vendas na mesa. Valem para todas as apresentações e não aparecem para o cliente."
                : alinhamento
                  ? "Alinhamento comercial com o time do cliente. As respostas dos corretores entram no slide “Respostas dos corretores”, no modo edição."
                  : "Esses dados preenchem a capa, o plano e o slide de investimento."}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="rounded-lg p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--hover)]">
            <X size={16} />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
          {modo !== "premissas" && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Campo label="Nome do cliente" full>
                  <input className={input} value={d.cliente} onChange={(e) => set("cliente", e.target.value)} placeholder="Ex.: Exalt Imóveis" required autoFocus />
                </Campo>
                <Campo label="Decisor na reunião" hint="Aparece na capa: “preparado para Ricardo”.">
                  <input className={input} value={d.decisor} onChange={(e) => set("decisor", e.target.value)} placeholder="Ex.: Ricardo" />
                </Campo>
                {modo === "novo" && modelos && modelos.length > 0 && (
                  <Campo label="Modelo" hint="Textos, fotos e slides vêm deste modelo.">
                    <select
                      className={input}
                      value={d.modeloId ?? ""}
                      onChange={(e) => {
                        const m = modelos.find((x) => x.id === e.target.value);
                        setD((atual) => ({ ...atual, modeloId: m?.id ?? null, social: m?.social ?? atual.social }));
                      }}
                    >
                      {[
                        ["Proposta de venda", modelosProposta],
                        ["Alinhamento comercial", modelosAlinhamento],
                      ].map(([rotulo, lista]) =>
                        (lista as ApModelo[]).length ? (
                          <optgroup key={rotulo as string} label={rotulo as string}>
                            {(lista as ApModelo[]).map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.nome}
                              </option>
                            ))}
                          </optgroup>
                        ) : null,
                      )}
                    </select>
                  </Campo>
                )}
                {!alinhamento && (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border)] px-3 py-2.5 sm:col-span-1">
                  <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#22d07d]" checked={d.social} onChange={(e) => set("social", e.target.checked)} />
                  <span>
                    <span className="block text-xs font-semibold text-[var(--text-title)]">Incluir social media</span>
                    <span className="block text-[11px] leading-4 text-[var(--muted-foreground)]">Mostra o slide de social media e inclui o serviço na proposta e no PDF.</span>
                  </span>
                </label>
                )}
                {!alinhamento && (
                <Campo label="Tipo">
                  <select className={input} value={d.tipo} onChange={(e) => set("tipo", e.target.value)}>
                    {["Imobiliária", "Incorporadora", "Construtora", "Corretor"].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Campo>
                )}
                <div className="sm:col-span-2">
                  <span className="mb-1.5 block text-xs font-semibold">Logo do cliente (opcional)</span>
                  <div className="flex items-center gap-3">
                    {(logoPrevia || d.logo) && <img src={logoPrevia ?? d.logo ?? ""} alt="" className="h-10 max-w-[140px] rounded-lg bg-[var(--hover)] object-contain p-1" />}
                    <Button type="button" variant="outline" size="sm" icon={enviandoLogo ? <Loader2 className="animate-spin" /> : <ImagePlus />} onClick={() => fileRef.current?.click()}>
                      {d.logo ? "Trocar logo" : "Enviar logo"}
                    </Button>
                    {d.logo && (
                      <Button type="button" variant="ghost" size="sm" onClick={() => set("logo", null)}>
                        Remover
                      </Button>
                    )}
                    <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void enviarLogo(e.target.files?.[0])} />
                  </div>
                </div>
                {!alinhamento && (
                <div className="sm:col-span-2">
                  <span className="mb-1.5 block text-xs font-semibold">Instagram do cliente (opcional)</span>
                  <div className="flex gap-2">
                    <input
                      className={input}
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
                    <Button type="button" variant="outline" icon={igBuscando ? <Loader2 className="animate-spin" /> : <AtSign />} onClick={() => void buscarFotos()} disabled={igBuscando}>
                      {ig ? "Buscar de novo" : "Buscar fotos"}
                    </Button>
                  </div>
                  <span className="mt-1 block text-[11px] leading-4 text-[var(--muted-foreground)]">
                    7 fotos vão para a espiral da capa (a mais profissional primeiro, depois as de mais curtidas) e os 9 posts mais recentes para a grade de social media. Funciona com perfis comerciais e de criador.
                  </span>
                  {igErro && (
                    <p className="mt-2 rounded-xl border border-[rgba(255,92,92,.35)] bg-[rgba(255,92,92,.08)] px-3 py-2 text-xs leading-5">
                      {igErro.msg}
                      {igErro.reconectar && (
                        <>
                          {" "}
                          <a href={LINK_RECONECTAR} className="font-semibold underline">
                            Reconectar a Meta com o Instagram
                          </a>
                        </>
                      )}
                    </p>
                  )}
                  {ig && (
                    <div className="mt-3 flex items-center gap-3">
                      <div className="flex flex-wrap gap-1.5">
                        {ig.capa.map((u) => (
                          <img key={u} src={u} alt="" className="h-14 w-11 rounded-md object-cover" />
                        ))}
                      </div>
                      <span className="text-[11px] leading-4 text-[var(--muted-foreground)]">
                        Capa pronta{ig.social.length ? ` · ${ig.social.length} posts para a grade` : ""}. Entra na apresentação ao salvar.
                      </span>
                    </div>
                  )}
                </div>
                )}
              </div>

              {!alinhamento && (
              <div>
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--muted-foreground)]">Investimento</h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Campo label="Valor do serviço por mês (R$)">
                    <input className={input} inputMode="decimal" value={mensalTxt} onChange={(e) => { setMensalTxt(e.target.value); set("mensal", lerNumeroBR(e.target.value) ?? 0); }} placeholder="Ex.: 3.500" />
                  </Campo>
                  <Campo label="Desconto do pagamento integral (%)">
                    <input className={input} inputMode="decimal" value={d.desconto || ""} onChange={(e) => set("desconto", Math.min(90, lerNumeroBR(e.target.value) ?? 0))} placeholder="Ex.: 15" />
                  </Campo>
                  <Campo label="Meses pagos no integral">
                    <input className={input} inputMode="numeric" value={d.meses} onChange={(e) => set("meses", Math.max(1, Math.round(lerNumeroBR(e.target.value) ?? 4)))} />
                  </Campo>
                  <Campo label="Parcelas sem juros (máximo)">
                    <input className={input} inputMode="numeric" value={d.parcelas} onChange={(e) => set("parcelas", Math.max(1, Math.round(lerNumeroBR(e.target.value) ?? 1)))} />
                  </Campo>
                  <Campo label="Participação na comissão (%)" hint="Opcional. Sobre as vendas de leads gerados pela Genesy; aparece junto ao preço.">
                    <input className={input} inputMode="decimal" value={d.comissao || ""} onChange={(e) => set("comissao", Math.min(100, lerNumeroBR(e.target.value) ?? 0))} placeholder="Sem participação" />
                  </Campo>
                  <Campo label="Data de início sugerida" hint="Vazio = próxima segunda-feira.">
                    <input className={input} type="date" value={d.inicio} onChange={(e) => set("inicio", e.target.value)} />
                  </Campo>
                  <Campo label="Proposta válida até" hint="Opcional. Aparece abaixo dos valores.">
                    <input className={input} type="date" value={d.validade} onChange={(e) => set("validade", e.target.value)} />
                  </Campo>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3 rounded-2xl border border-[var(--border)] bg-[var(--hover)] p-4 sm:grid-cols-4">
                  {[
                    [`${inv.meses} meses no mensal`, brl(inv.totalMensal)],
                    ["Integral", brl(inv.integral)],
                    ["Economia", `${brl(inv.economia)} (${fmtNum(inv.desconto, 1)}%)`],
                    [`${inv.parcelas}x sem juros`, brl(inv.parcela, true)],
                    ...(d.comissao > 0 ? [["Comissão", `+ ${fmtNum(d.comissao, 1)}%`]] : []),
                  ].map(([l, v]) => (
                    <div key={l}>
                      <span className="block text-[11px] text-[var(--muted-foreground)]">{l}</span>
                      <b className="block whitespace-nowrap text-sm tabular-nums">{v}</b>
                    </div>
                  ))}
                </div>
              </div>
              )}
            </>
          )}

          {!alinhamento && (
          <details open={modo === "premissas"} className="rounded-2xl border border-[var(--border)] p-4">
            <summary className="cursor-pointer text-sm font-semibold">Premissas do cálculo de vendas na mesa</summary>
            <p className="mt-2 text-xs leading-5 text-[var(--muted-foreground)]">
              Cada ponto encontrado no diagnóstico aumenta as vendas possíveis nesta proporção. O resultado é limitado pelo teto. Só você vê estes números.
            </p>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {(Object.keys(PREMISSAS_PADRAO) as (keyof ApPremissas)[]).map((k) => (
                <Campo key={k} label={PREMISSAS_ROTULOS[k]}>
                  <input
                    className={input}
                    inputMode="decimal"
                    value={p[k]}
                    onChange={(e) => {
                      setP((atual) => ({ ...atual, [k]: lerNumeroBR(e.target.value) ?? 0 }));
                      setPremMudou(true);
                    }}
                  />
                </Campo>
              ))}
            </div>
            <button
              type="button"
              className="mt-3 text-xs text-[var(--muted-foreground)] underline"
              onClick={() => {
                setP(PREMISSAS_PADRAO);
                setPremMudou(true);
              }}
            >
              Voltar aos valores padrão
            </button>
          </details>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--border)] px-5 py-3.5">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={salvando || enviandoLogo}>
            {modo === "novo" ? "Criar e apresentar" : "Salvar"}
          </Button>
        </div>
      </form>
    </div>
  );
}
