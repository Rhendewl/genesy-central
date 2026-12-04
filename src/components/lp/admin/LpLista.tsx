"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Copy, CopyPlus, ExternalLink, Folder, FolderPlus, LayoutTemplate, Pencil, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { Button } from "@/components/ui/button";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { AdminModal, Field, StatusChip, inputClass } from "@/components/membros/admin/shared";
import { lpUrlPublica } from "@/lib/lp/host";
import { LP_MODELOS, itensDoPadrao, modeloInfo, type LpModelo, type LpPasta } from "@/lib/lp/types";
import { conversao, lpApi, type ListaPayload, type PaginaResumo } from "./api";
import { MiniModelo } from "./MiniModelo";
import { PadraoCliente } from "./PadraoCliente";

const numero = (n: number) => n.toLocaleString("pt-BR");

export function LpLista() {
  const router = useRouter();
  const [dados, setDados] = useState<ListaPayload | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pastaId, setPastaId] = useState<string | null>(null);
  const [novaPasta, setNovaPasta] = useState(false);
  const [editarPasta, setEditarPasta] = useState<LpPasta | null>(null);
  const [excluirPasta, setExcluirPasta] = useState<LpPasta | null>(null);
  const [novaPagina, setNovaPagina] = useState(false);
  const [padrao, setPadrao] = useState<LpPasta | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [nomePasta, setNomePasta] = useState("");
  const [clienteId, setClienteId] = useState("");
  const [nomePagina, setNomePagina] = useState("");
  const [modelo, setModelo] = useState<LpModelo>("lancamento");

  const carregar = useCallback(async () => {
    try {
      const json = await lpApi<ListaPayload>("");
      setDados(json);
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, []);

  useEffect(() => {
    void carregar();
    const inicial = new URLSearchParams(window.location.search).get("cliente");
    if (inicial) setPastaId(inicial);
  }, [carregar]);

  function abrirPasta(id: string | null) {
    setPastaId(id);
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("cliente", id);
    else url.searchParams.delete("cliente");
    window.history.replaceState(null, "", url);
  }

  const pasta = dados?.pastas.find((p) => p.id === pastaId) ?? null;
  const paginas = useMemo(() => (dados?.paginas ?? []).filter((p) => !pasta || p.pasta_id === pasta.id), [dados, pasta]);
  const porPasta = useMemo(() => {
    const m = new Map<string, { paginas: number; leads: number }>();
    for (const p of dados?.paginas ?? []) {
      const c = m.get(p.pasta_id) ?? { paginas: 0, leads: 0 };
      c.paginas += 1;
      c.leads += p.leads;
      m.set(p.pasta_id, c);
    }
    return m;
  }, [dados]);
  const clientesLivres = (dados?.clientes ?? []).filter((c) => !dados?.pastas.some((p) => p.agency_client_id === c.id));

  async function executar(acao: () => Promise<void>) {
    setOcupado(true);
    try {
      await acao();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível concluir");
    } finally {
      setOcupado(false);
    }
  }

  const criarPasta = () =>
    executar(async () => {
      const json = await lpApi<{ pasta: LpPasta }>("", "POST", { nome: nomePasta, agency_client_id: clienteId || null });
      setNovaPasta(false);
      setNomePasta("");
      setClienteId("");
      await carregar();
      abrirPasta(json.pasta.id);
      toast.success("Pasta criada");
    });

  const renomearPasta = () =>
    executar(async () => {
      if (!editarPasta) return;
      await lpApi(`/pastas/${editarPasta.id}`, "PATCH", { nome: nomePasta });
      setEditarPasta(null);
      setNomePasta("");
      await carregar();
      toast.success("Pasta renomeada");
    });

  const apagarPasta = () =>
    executar(async () => {
      if (!excluirPasta) return;
      await lpApi(`/pastas/${excluirPasta.id}`, "DELETE");
      setExcluirPasta(null);
      abrirPasta(null);
      await carregar();
      toast.success("Pasta excluída");
    });

  const criarPagina = () =>
    executar(async () => {
      if (!pasta) return;
      const json = await lpApi<{ pagina: { id: string } }>("/paginas", "POST", { nome: nomePagina, pasta_id: pasta.id, modelo });
      router.push(`/landing-pages/${json.pagina.id}`);
    });

  const duplicar = (p: PaginaResumo) =>
    executar(async () => {
      const json = await lpApi<{ pagina: { id: string } }>(`/paginas/${p.id}/duplicar`, "POST", {});
      toast.success("Cópia criada em rascunho");
      router.push(`/landing-pages/${json.pagina.id}`);
    });

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-6xl space-y-6 px-4 pb-28 sm:px-6">
        <div className="-mx-4 sm:-mx-6">
          <Header
            title="Landing pages"
            subtitle="Páginas de captação por cliente, em lp.genesycompany.com"
            actions={
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  icon={<FolderPlus />}
                  onClick={() => {
                    setNomePasta("");
                    setClienteId("");
                    setNovaPasta(true);
                  }}
                >
                  Novo cliente
                </Button>
                {pasta && (
                  <Button
                    size="sm"
                    icon={<Plus />}
                    onClick={() => {
                      setNomePagina("");
                      setModelo("lancamento");
                      setNovaPagina(true);
                    }}
                  >
                    Nova página
                  </Button>
                )}
              </div>
            }
          />
        </div>

        {!dados ? (
          erro ? (
            <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">
              {erro}
              <p className="mt-2 text-xs">Se as tabelas ainda não existem, rode o SQL das landing pages no Supabase.</p>
            </div>
          ) : (
            <div className="lc-card h-56 animate-pulse rounded-2xl" />
          )
        ) : dados.pastas.length === 0 ? (
          <div className="lc-card flex flex-col items-center gap-3 rounded-2xl p-10 text-center">
            <Folder size={26} className="text-[var(--muted-foreground)]" />
            <p className="text-sm font-semibold text-[var(--text-title)]">Comece criando a pasta de um cliente</p>
            <p className="max-w-sm text-xs leading-5 text-[var(--muted-foreground)]">Cada cliente tem a própria pasta. Dentro dela ficam as landing pages, cada uma com seu pixel e o envio de leads para o CRM do cliente.</p>
            <Button size="sm" icon={<FolderPlus />} onClick={() => setNovaPasta(true)}>
              Criar pasta de cliente
            </Button>
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
            {/* Pastas */}
            <nav aria-label="Clientes" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
              <BotaoPasta ativo={!pasta} nome="Todos os clientes" detalhe={`${numero(dados.paginas.length)} páginas`} onClick={() => abrirPasta(null)} />
              {dados.pastas.map((p) => {
                const c = porPasta.get(p.id) ?? { paginas: 0, leads: 0 };
                return <BotaoPasta key={p.id} ativo={pasta?.id === p.id} nome={p.nome} detalhe={`${numero(c.paginas)} ${c.paginas === 1 ? "página" : "páginas"} · ${numero(c.leads)} leads`} onClick={() => abrirPasta(p.id)} />;
              })}
            </nav>

            {/* Páginas */}
            <div className="min-w-0 space-y-4">
              {pasta && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-[var(--text-title)]">{pasta.nome}</h2>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs" onClick={() => setPadrao(pasta)} title="Marca, pixel e webhook que toda página nova deste cliente já traz">
                      <SlidersHorizontal size={13} /> Padrão do cliente
                      <span className="rounded-full px-1.5 text-[10px] font-bold tabular-nums" style={{ background: itensDoPadrao(pasta) ? "rgba(52,211,153,.16)" : "var(--hover)", color: itensDoPadrao(pasta) ? "#34d399" : "var(--muted-foreground)" }}>
                        {itensDoPadrao(pasta)}/6
                      </span>
                    </button>
                    <button
                      type="button"
                      className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                      onClick={() => {
                        setNomePasta(pasta.nome);
                        setEditarPasta(pasta);
                      }}
                    >
                      <Pencil size={13} /> Renomear
                    </button>
                    <button type="button" className="lc-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-xs" onClick={() => setExcluirPasta(pasta)}>
                      <Trash2 size={13} /> Excluir pasta
                    </button>
                  </div>
                </div>
              )}
              {paginas.length === 0 ? (
                <div className="lc-card flex flex-col items-center gap-3 rounded-2xl p-10 text-center">
                  <LayoutTemplate size={26} className="text-[var(--muted-foreground)]" />
                  <p className="text-sm font-semibold text-[var(--text-title)]">{pasta ? "Nenhuma página neste cliente" : "Nenhuma página ainda"}</p>
                  <p className="max-w-sm text-xs leading-5 text-[var(--muted-foreground)]">
                    {pasta ? "Escolha um dos três modelos, troque textos e imagens e publique." : "Abra a pasta de um cliente para criar a primeira página."}
                  </p>
                  {pasta && (
                    <Button size="sm" icon={<Plus />} onClick={() => setNovaPagina(true)}>
                      Criar página
                    </Button>
                  )}
                </div>
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {paginas.map((p, i) => (
                    <motion.article key={p.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} className="lc-card flex flex-col overflow-hidden rounded-2xl">
                      <Link href={`/landing-pages/${p.id}`} className="block">
                        <div className="relative aspect-[16/9] overflow-hidden bg-[var(--hover)]">
                          {p.conteudo.fundo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.conteudo.fundo_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                          ) : (
                            <MiniModelo modelo={p.modelo} cor={p.conteudo.cor} />
                          )}
                          <span className="absolute left-2 top-2">
                            <StatusChip publicado={p.publicado} />
                          </span>
                        </div>
                        <div className="space-y-1 p-4 pb-3">
                          <p className="truncate text-[15px] font-semibold text-[var(--text-title)]">{p.nome}</p>
                          <p className="truncate text-xs text-[var(--muted-foreground)]">
                            {modeloInfo(p.modelo).nome}
                            {!pasta && ` · ${dados.pastas.find((x) => x.id === p.pasta_id)?.nome ?? ""}`}
                          </p>
                        </div>
                        <dl className="grid grid-cols-3 gap-2 px-4 pb-4 text-xs text-[var(--muted-foreground)]">
                          {[
                            ["Visitas", numero(p.visitas)],
                            ["Leads", numero(p.leads)],
                            ["Conversão", conversao(p.visitas, p.leads)],
                          ].map(([rotulo, valor]) => (
                            <div key={rotulo}>
                              <dd className="text-base font-semibold tabular-nums text-[var(--text-title)]">{valor}</dd>
                              <dt>{rotulo}</dt>
                            </div>
                          ))}
                        </dl>
                      </Link>
                      <div className="mt-auto flex gap-2 border-t border-[var(--border)] p-3">
                        <button
                          type="button"
                          className="lc-btn inline-flex flex-1 items-center justify-center gap-1.5 px-2 py-1.5 text-xs"
                          onClick={() => {
                            void navigator.clipboard.writeText(lpUrlPublica(p.slug));
                            toast.success("Link copiado");
                          }}
                        >
                          <Copy size={13} /> Link
                        </button>
                        <a href={`/lp/${p.slug}`} target="_blank" rel="noreferrer" aria-label="Abrir página" title={p.publicado ? "Abrir página" : "Publique para abrir"} className={`lc-btn inline-flex items-center px-2.5 py-1.5 text-xs ${p.publicado ? "" : "pointer-events-none opacity-40"}`}>
                          <ExternalLink size={13} />
                        </a>
                        <button type="button" disabled={ocupado} className="lc-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs" onClick={() => void duplicar(p)}>
                          <CopyPlus size={13} /> Duplicar
                        </button>
                      </div>
                    </motion.article>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <AdminModal
        open={novaPasta}
        title="Novo cliente"
        subtitle="A pasta reúne as landing pages desse cliente."
        onClose={() => setNovaPasta(false)}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setNovaPasta(false)}>
              Cancelar
            </Button>
            <Button size="sm" loading={ocupado} onClick={() => void criarPasta()}>
              Criar pasta
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {clientesLivres.length > 0 && (
            <Field label="Cliente da carteira" hint="Opcional. Escolha para usar o nome do cadastro.">
              <select
                className={`${inputClass} w-full`}
                value={clienteId}
                onChange={(e) => {
                  setClienteId(e.target.value);
                  const c = clientesLivres.find((x) => x.id === e.target.value);
                  if (c) setNomePasta(c.nome);
                }}
              >
                <option value="">Cliente fora da carteira</option>
                {clientesLivres.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Nome da pasta">
            <input className={`${inputClass} w-full`} value={nomePasta} autoFocus onChange={(e) => setNomePasta(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void criarPasta()} placeholder="Ex.: Construtora Horizonte" />
          </Field>
        </div>
      </AdminModal>

      <AdminModal
        open={Boolean(editarPasta)}
        title="Renomear pasta"
        onClose={() => setEditarPasta(null)}
        width="max-w-md"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditarPasta(null)}>
              Cancelar
            </Button>
            <Button size="sm" loading={ocupado} onClick={() => void renomearPasta()}>
              Salvar nome
            </Button>
          </>
        }
      >
        <Field label="Nome da pasta">
          <input className={`${inputClass} w-full`} value={nomePasta} autoFocus onChange={(e) => setNomePasta(e.target.value)} onKeyDown={(e) => e.key === "Enter" && void renomearPasta()} />
        </Field>
      </AdminModal>

      <AdminModal
        open={novaPagina}
        title="Nova página"
        subtitle={pasta ? `Em ${pasta.nome}. Já vem com o padrão do cliente; textos e imagens você troca em seguida.` : undefined}
        onClose={() => setNovaPagina(false)}
        width="max-w-3xl"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setNovaPagina(false)}>
              Cancelar
            </Button>
            <Button size="sm" loading={ocupado} disabled={!nomePagina.trim()} onClick={() => void criarPagina()}>
              Criar página
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <Field label="Nome da página" hint="Só você vê. Vira também o endereço inicial, que dá para trocar depois.">
            <input className={`${inputClass} w-full`} value={nomePagina} autoFocus onChange={(e) => setNomePagina(e.target.value)} placeholder="Ex.: Residencial Atlântico" />
          </Field>
          <div>
            <span className="mb-2 block text-xs font-semibold text-[var(--text-title)]">Modelo</span>
            <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Modelo">
              {LP_MODELOS.map((m) => {
                const ativo = modelo === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={ativo}
                    onClick={() => setModelo(m.id)}
                    className="overflow-hidden rounded-xl border text-left transition"
                    style={{ borderColor: ativo ? "var(--text-title)" : "var(--border)", boxShadow: ativo ? "0 0 0 1px var(--text-title)" : "none" }}
                  >
                    <div className="aspect-[16/10] overflow-hidden">
                      <MiniModelo modelo={m.id} cor={m.conteudo.cor} />
                    </div>
                    <div className="space-y-1 p-3">
                      <p className="text-sm font-semibold text-[var(--text-title)]">{m.nome}</p>
                      <p className="text-[11px] leading-4 text-[var(--muted-foreground)]">{m.indicado}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </AdminModal>

      {padrao && (
        <PadraoCliente
          pasta={padrao}
          capiDisponivel={dados?.capi_disponivel ?? false}
          onFechar={() => setPadrao(null)}
          onSalvo={() => {
            setPadrao(null);
            void carregar();
          }}
        />
      )}

      <ConfirmActionModal
        open={Boolean(excluirPasta)}
        title="Excluir pasta"
        description={`A pasta "${excluirPasta?.nome ?? ""}" só é excluída se estiver vazia. As páginas dela precisam ser excluídas ou movidas antes.`}
        loading={ocupado}
        onCancel={() => setExcluirPasta(null)}
        onConfirm={apagarPasta}
      />
    </div>
  );
}

function BotaoPasta({ ativo, nome, detalhe, onClick }: { ativo: boolean; nome: string; detalhe: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={ativo ? "true" : undefined}
      className="flex shrink-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition lg:w-full"
      style={{ borderColor: ativo ? "var(--text-title)" : "var(--border)", background: ativo ? "var(--hover)" : "transparent" }}
    >
      <Folder size={17} className="shrink-0" style={{ color: ativo ? "var(--text-title)" : "var(--muted-foreground)" }} />
      <span className="min-w-0">
        <span className="block max-w-[180px] truncate text-sm font-medium text-[var(--text-title)]">{nome}</span>
        <span className="block whitespace-nowrap text-[11px] text-[var(--muted-foreground)]">{detalhe}</span>
      </span>
    </button>
  );
}
