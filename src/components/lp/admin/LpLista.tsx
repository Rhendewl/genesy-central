"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Copy, CopyPlus, ExternalLink, Eye, Folder, FolderPlus, LayoutGrid, LayoutTemplate, Pencil, Plus, Radio, SlidersHorizontal, Trash2, UserPlus, Users } from "lucide-react";
import { toast } from "sonner";
import { Header } from "@/components/layout/Header";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { AdminModal, Field, inputClass } from "@/components/membros/admin/shared";
import { lpUrlPublica } from "@/lib/lp/host";
import { LP_MODELOS, itensDoPadrao, modeloInfo, type LpModelo, type LpPasta } from "@/lib/lp/types";
import { conversao, lpApi, type ListaPayload, type PaginaResumo } from "./api";
import { MiniModelo } from "./MiniModelo";
import { PadraoCliente } from "./PadraoCliente";
import { Botao, Brilho, Contorno, EtiquetaEstado, corDoTexto } from "./ui";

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

  const totais = useMemo(() => {
    const todas = dados?.paginas ?? [];
    const visitas = todas.reduce((t, p) => t + p.visitas, 0);
    const leads = todas.reduce((t, p) => t + p.leads, 0);
    return { paginas: todas.length, noAr: todas.filter((p) => p.publicado).length, visitas, leads };
  }, [dados]);
  const corPasta = (p: LpPasta) => p.marca.cor || corDoTexto(p.nome);

  return (
    <div className="dashboard-geral-bg">
      <div className="relative isolate mx-auto mb-24 max-w-6xl space-y-6 px-4 pb-10 sm:px-6">
        <div aria-hidden className="modulo-vidro" />
        <div className="-mx-4 sm:-mx-6">
          <Header
            title="Landing pages"
            subtitle="Páginas de captação por cliente, em lp.genesycompany.com"
            actions={
              <div className="flex gap-2">
                <Botao
                  tamanho="md"
                  icone={<FolderPlus size={15} />}
                  onClick={() => {
                    setNomePasta("");
                    setClienteId("");
                    setNovaPasta(true);
                  }}
                >
                  Novo cliente
                </Botao>
                {pasta && (
                  <Botao
                    variante="acao"
                    tamanho="md"
                    icone={<Plus size={15} />}
                    onClick={() => {
                      setNomePagina("");
                      setModelo("lancamento");
                      setNovaPagina(true);
                    }}
                  >
                    Nova página
                  </Botao>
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
          <div className="glass-folder-card relative flex flex-col items-center gap-3 rounded-[24px] border p-12 text-center">
            <Contorno cor="#7c6fe8" />
            <Brilho cor="#7c6fe8" canto="topo" opacidade={0.28} />
            <span className="relative flex h-14 w-14 items-center justify-center rounded-2xl text-white" style={{ background: "linear-gradient(135deg,#4f8df7,#7c6fe8)", boxShadow: "0 12px 28px -10px rgba(99,120,240,.8)" }}>
              <Folder size={24} />
            </span>
            <p className="relative text-base font-semibold text-[var(--text-title)]">Comece criando a pasta de um cliente</p>
            <p className="relative max-w-sm text-xs leading-5 text-[var(--muted-foreground)]">Cada cliente tem a própria pasta. Dentro dela ficam as landing pages, cada uma com seu pixel e o envio de leads para o CRM do cliente.</p>
            <Botao variante="acao" tamanho="md" className="relative" icone={<FolderPlus size={15} />} onClick={() => setNovaPasta(true)}>
              Criar pasta de cliente
            </Botao>
          </div>
        ) : (
          <>
            {/* Números do módulo */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { rotulo: "Clientes", valor: numero(dados.pastas.length), detalhe: `${numero(totais.paginas)} ${totais.paginas === 1 ? "página" : "páginas"}`, cor: "#7c6fe8", icone: Users },
                { rotulo: "No ar", valor: numero(totais.noAr), detalhe: totais.paginas - totais.noAr ? `${numero(totais.paginas - totais.noAr)} em rascunho` : "Nenhum rascunho", cor: "#34d399", icone: Radio },
                { rotulo: "Visitas", valor: numero(totais.visitas), detalhe: "Em todas as páginas", cor: "#38bdf8", icone: Eye },
                { rotulo: "Leads", valor: numero(totais.leads), detalhe: `Conversão ${conversao(totais.visitas, totais.leads)}`, cor: "#f59e0b", icone: UserPlus },
              ].map((t, i) => (
                <motion.div key={t.rotulo} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="glass-folder-card relative rounded-[22px] border p-4">
                  <Contorno cor={t.cor} />
                  <Brilho cor={t.cor} canto="topo-direita" opacidade={0.35} />
                  <div className="relative flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--muted-foreground)]">{t.rotulo}</span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${t.cor} 18%, transparent)`, color: t.cor }}>
                      <t.icone size={15} />
                    </span>
                  </div>
                  <p className="relative mt-2 text-[28px] font-bold leading-none tracking-tight tabular-nums text-[var(--text-title)]">{t.valor}</p>
                  <p className="relative mt-1.5 text-[11px] text-[var(--muted-foreground)]">{t.detalhe}</p>
                </motion.div>
              ))}
            </div>

            {/* Pastas dos clientes */}
            {/* Rolagem horizontal quando há muitas pastas. A folga em volta (com margem
                negativa) existe para a sombra dos cartões não ser cortada pela caixa de rolagem. */}
            <nav aria-label="Clientes" className="pointer-events-none -mx-6 -my-9 flex gap-3 overflow-x-auto px-6 py-9 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <CartaoPasta ativo={!pasta} nome="Todos os clientes" detalhe={`${numero(dados.paginas.length)} ${dados.paginas.length === 1 ? "página" : "páginas"}`} cor="#94a3b8" icone={<LayoutGrid size={18} />} onClick={() => abrirPasta(null)} />
              {dados.pastas.map((p) => {
                const c = porPasta.get(p.id) ?? { paginas: 0, leads: 0 };
                return (
                  <CartaoPasta
                    key={p.id}
                    ativo={pasta?.id === p.id}
                    nome={p.nome}
                    detalhe={`${numero(c.paginas)} ${c.paginas === 1 ? "página" : "páginas"} · ${numero(c.leads)} leads`}
                    cor={corPasta(p)}
                    icone={
                      p.marca.logo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.marca.logo_url} alt="" className="h-full w-full object-contain p-1.5" />
                      ) : (
                        <Folder size={18} />
                      )
                    }
                    onClick={() => abrirPasta(p.id)}
                  />
                );
              })}
            </nav>

            {/* Cliente aberto */}
            {pasta && (
              <motion.div key={pasta.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="glass-folder-card relative flex flex-wrap items-center justify-between gap-3 rounded-[22px] border px-5 py-4">
                <Contorno cor={corPasta(pasta)} />
                <Brilho cor={corPasta(pasta)} canto="topo-esquerda" opacidade={0.28} />
                <div className="relative min-w-0">
                  <h2 className="truncate text-lg font-semibold tracking-tight text-[var(--text-title)]">{pasta.nome}</h2>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    {itensDoPadrao(pasta) ? `Padrão do cliente com ${itensDoPadrao(pasta)} de 6 itens: toda página nova já nasce com eles.` : "Preencha o padrão do cliente para as páginas novas já nascerem com marca, pixel e webhook."}
                  </p>
                </div>
                <div className="relative flex flex-wrap gap-2">
                  <Botao icone={<SlidersHorizontal size={13} />} onClick={() => setPadrao(pasta)} title="Marca, pixel e webhook que toda página nova deste cliente já traz">
                    Padrão do cliente
                    <span className="rounded-full px-1.5 text-[10px] font-bold tabular-nums" style={{ background: itensDoPadrao(pasta) ? "rgba(52,211,153,.2)" : "rgba(245,158,11,.2)", color: itensDoPadrao(pasta) ? "#34d399" : "#f59e0b" }}>
                      {itensDoPadrao(pasta)}/6
                    </span>
                  </Botao>
                  <Botao
                    icone={<Pencil size={13} />}
                    onClick={() => {
                      setNomePasta(pasta.nome);
                      setEditarPasta(pasta);
                    }}
                  >
                    Renomear
                  </Botao>
                  <Botao variante="perigo" icone={<Trash2 size={13} />} onClick={() => setExcluirPasta(pasta)}>
                    Excluir pasta
                  </Botao>
                </div>
              </motion.div>
            )}

            {/* Páginas */}
            {paginas.length === 0 ? (
              <div className="glass-folder-card relative flex flex-col items-center gap-3 rounded-[24px] border p-12 text-center">
                <Contorno cor="#4f8df7" />
                <Brilho cor="#4f8df7" canto="topo" opacidade={0.25} />
                <LayoutTemplate size={26} className="relative text-[var(--muted-foreground)]" />
                <p className="relative text-sm font-semibold text-[var(--text-title)]">{pasta ? "Nenhuma página neste cliente" : "Nenhuma página ainda"}</p>
                <p className="relative max-w-sm text-xs leading-5 text-[var(--muted-foreground)]">{pasta ? "Escolha um dos três modelos, troque textos e imagens e publique." : "Abra a pasta de um cliente para criar a primeira página."}</p>
                {pasta && (
                  <Botao variante="acao" tamanho="md" className="relative" icone={<Plus size={15} />} onClick={() => setNovaPagina(true)}>
                    Criar página
                  </Botao>
                )}
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {paginas.map((p, i) => {
                  const cor = p.conteudo.cor;
                  return (
                    <motion.article key={p.id} layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -5 }} transition={{ delay: Math.min(i, 8) * 0.04, duration: 0.25 }} className="glass-folder-card group relative flex flex-col rounded-[24px] border">
                      <Contorno cor={cor} />
                      <Brilho cor={cor} canto="base-direita" opacidade={0.22} />
                      <Link href={`/landing-pages/${p.id}`} className="relative block">
                        <div className="relative m-2 aspect-[16/9] overflow-hidden rounded-[18px] bg-[var(--hover)]">
                          {p.conteudo.fundo_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={p.conteudo.fundo_url} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.05]" loading="lazy" />
                          ) : (
                            <MiniModelo modelo={p.modelo} cor={cor} />
                          )}
                          <span className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(0,0,0,.28) 0%, transparent 38%, rgba(0,0,0,.5) 100%)" }} />
                          <EtiquetaEstado noAr={p.publicado} className="absolute left-2.5 top-2.5" />
                          <span className="absolute bottom-2.5 left-2.5 rounded-full px-2.5 py-1 text-[11px] font-semibold text-white" style={{ background: "rgba(15,23,42,.5)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", boxShadow: "inset 0 0 0 1px rgba(255,255,255,.18)" }}>
                            {modeloInfo(p.modelo).nome}
                          </span>
                        </div>
                        <div className="space-y-0.5 px-4 pb-3 pt-2">
                          <p className="truncate text-base font-semibold tracking-tight text-[var(--text-title)]">{p.nome}</p>
                          <p className="truncate text-xs text-[var(--muted-foreground)]">
                            lp.genesycompany.com/{p.slug}
                            {!pasta && ` · ${dados.pastas.find((x) => x.id === p.pasta_id)?.nome ?? ""}`}
                          </p>
                        </div>
                        <dl className="mx-4 mb-4 grid grid-cols-3 gap-2 rounded-2xl p-3 text-[11px] text-[var(--muted-foreground)]" style={{ background: "color-mix(in srgb, var(--text-title) 5%, transparent)" }}>
                          {[
                            ["Visitas", numero(p.visitas)],
                            ["Leads", numero(p.leads)],
                            ["Conversão", conversao(p.visitas, p.leads)],
                          ].map(([rotulo, valor]) => (
                            <div key={rotulo}>
                              <dd className="text-lg font-bold leading-tight tabular-nums text-[var(--text-title)]">{valor}</dd>
                              <dt>{rotulo}</dt>
                            </div>
                          ))}
                        </dl>
                      </Link>
                      <div className="relative mt-auto flex gap-2 px-4 pb-4">
                        <Botao variante="primario" className="flex-1" icone={<Pencil size={13} />} href={`/landing-pages/${p.id}`}>
                          Editar
                        </Botao>
                        <Botao
                          tamanho="icone"
                          icone={<Copy size={14} />}
                          aria-label="Copiar link"
                          title="Copiar link"
                          onClick={() => {
                            void navigator.clipboard.writeText(lpUrlPublica(p.slug));
                            toast.success("Link copiado");
                          }}
                        />
                        <Botao tamanho="icone" icone={<ExternalLink size={14} />} href={`/lp/${p.slug}`} externo disabled={!p.publicado} aria-label="Abrir página" title={p.publicado ? "Abrir página" : "Publique para abrir"} />
                        <Botao tamanho="icone" icone={<CopyPlus size={14} />} disabled={ocupado} aria-label="Duplicar" title="Duplicar" onClick={() => void duplicar(p)} />
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </>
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
            <Botao variante="fantasma" onClick={() => setNovaPasta(false)}>Cancelar</Botao>
            <Botao variante="acao" carregando={ocupado} onClick={() => void criarPasta()}>Criar pasta</Botao>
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
            <Botao variante="fantasma" onClick={() => setEditarPasta(null)}>Cancelar</Botao>
            <Botao variante="primario" carregando={ocupado} onClick={() => void renomearPasta()}>Salvar nome</Botao>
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
            <Botao variante="fantasma" onClick={() => setNovaPagina(false)}>Cancelar</Botao>
            <Botao variante="acao" carregando={ocupado} disabled={!nomePagina.trim()} onClick={() => void criarPagina()}>Criar página</Botao>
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
                    className="glass-folder-card relative overflow-hidden rounded-2xl border text-left transition"
                    style={{ opacity: ativo ? 1 : 0.7 }}
                  >
                    <Contorno cor={ativo ? m.conteudo.cor : "transparent"} forte={ativo} />
                    <div className="m-1.5 aspect-[16/10] overflow-hidden rounded-xl">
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

function CartaoPasta({ ativo, nome, detalhe, cor, icone, onClick }: { ativo: boolean; nome: string; detalhe: string; cor: string; icone: React.ReactNode; onClick: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      aria-current={ativo ? "true" : undefined}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.2 }}
      className="glass-folder-card pointer-events-auto relative flex w-[212px] shrink-0 items-center gap-3 rounded-[20px] border px-3.5 py-3 text-left"
      style={{ opacity: ativo ? 1 : 0.78 }}
    >
      <Contorno cor={ativo ? cor : "transparent"} forte={ativo} />
      {ativo && <Brilho cor={cor} canto="topo-esquerda" opacidade={0.4} />}
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${cor} 85%, #fff), ${cor})`, color: "#fff", boxShadow: `0 8px 18px -8px ${cor}, inset 0 1px 0 rgba(255,255,255,.35)` }}>
        {icone}
      </span>
      <span className="relative min-w-0">
        <span className="block truncate text-sm font-semibold text-[var(--text-title)]">{nome}</span>
        <span className="block truncate text-[11px] text-[var(--muted-foreground)]">{detalhe}</span>
      </span>
    </motion.button>
  );
}
