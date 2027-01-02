"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Copy, Copyright, ExternalLink, EyeOff, Rocket, Save, FileText, Images, ListChecks, MapPin, MessageCircle, Palette, PanelTop, Plug, RotateCcw, Sparkles, UploadCloud, Users } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { LinhaOpcao, Segmentos } from "@/components/aovivo/admin/ui";
import { lpUrlPublica } from "@/lib/lp/host";
import { LP_LIMITES, LP_MODELOS, coresDaPagina, faltaParaPublicar, linkDaChamada, linkSeguro, mascaraWhatsapp, modeloInfo, normalizarConteudo, type LpConteudo, type LpModelo, type LpPagina } from "@/lib/lp/types";
import { lpApi, type PaginaCompleta } from "./api";
import { BlocoPagina, estadoFotos } from "./BlocoPagina";
import { Botao, Contorno, EtiquetaEstado } from "./ui";
import { CorCampo, GaleriaCampo, Grupo, IconeCampo, ImagemCampo, ListaCampos, Rotulo, Texto, campo } from "./campos";
import { IntegracoesTab, type Integracoes } from "./IntegracoesTab";
import { LeadsTab } from "./LeadsTab";
import { MiniModelo } from "./MiniModelo";
import { Previa } from "./Previa";

type Aba = "pagina" | "integracoes" | "leads";
type BlocoId = "aparencia" | "hero" | "empreendimento" | "diferenciais" | "areas" | "formulario" | "localizacao" | "rodape";

// Amostras para começar rápido: tons que funcionam em imóvel (bronze, verde, azul, vinho, grafite).
const AMOSTRAS = ["#b08d57", "#8a6a3b", "#0e7c66", "#1f4e79", "#7a1f2b", "#e4572e", "#111111", "#ffffff"];

const ABAS: { key: Aba; label: string; icon: typeof FileText }[] = [
  { key: "pagina", label: "Página", icon: FileText },
  { key: "integracoes", label: "Integrações", icon: Plug },
  { key: "leads", label: "Leads", icon: Users },
];

interface Rascunho {
  nome: string;
  slug: string;
  pasta_id: string;
  modelo: LpModelo;
  conteudo: LpConteudo;
  integracoes: Integracoes;
}

function rascunhoDe(p: LpPagina): Rascunho {
  return {
    nome: p.nome,
    slug: p.slug,
    pasta_id: p.pasta_id,
    modelo: p.modelo,
    conteudo: p.conteudo,
    integracoes: {
      meta_pixel_id: p.meta_pixel_id ?? "",
      meta_capi_token: "",
      remover_token: false,
      meta_test_event_code: p.meta_test_event_code ?? "",
      webhook_url: p.webhook_url ?? "",
      crm_stage_id: p.crm_stage_id ?? "",
    },
  };
}

export function LpEditor({ id }: { id: string }) {
  const router = useRouter();
  const [dados, setDados] = useState<PaginaCompleta | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [r, setR] = useState<Rascunho | null>(null);
  const [aba, setAba] = useState<Aba>("pagina");
  const [bloco, setBloco] = useState<BlocoId | null>("hero");
  const [foco, setFoco] = useState<{ secao: string; vez: number } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [excluir, setExcluir] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const json = await lpApi<PaginaCompleta>(`/paginas/${id}`);
      setDados(json);
      setR((atual) => atual ?? rascunhoDe(json.pagina));
      setErro(null);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Erro ao carregar");
    }
  }, [id]);

  useEffect(() => {
    void carregar();
    const inicial = new URLSearchParams(window.location.search).get("aba");
    if (inicial && ABAS.some((a) => a.key === inicial)) setAba(inicial as Aba);
    // Link antigo da aba Formulário: agora é um bloco da página.
    if (inicial === "formulario") setBloco("formulario");
  }, [carregar]);

  function trocarAba(nova: Aba) {
    setAba(nova);
    const url = new URL(window.location.href);
    if (nova === "pagina") url.searchParams.delete("aba");
    else url.searchParams.set("aba", nova);
    window.history.replaceState(null, "", url);
  }

  const base = useMemo(() => (dados ? rascunhoDe(dados.pagina) : null), [dados]);
  const sujo = Boolean(r && base && JSON.stringify(r) !== JSON.stringify(base));

  useEffect(() => {
    if (!sujo) return;
    const aviso = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", aviso);
    return () => window.removeEventListener("beforeunload", aviso);
  }, [sujo]);

  /** Abre (ou fecha) um bloco e leva a prévia até ele. */
  const abrirBloco = useCallback((idBloco: string) => {
    setBloco((atual) => (atual === idBloco ? null : (idBloco as BlocoId)));
    setFoco({ secao: idBloco === "aparencia" ? "hero" : idBloco, vez: Date.now() });
  }, []);

  const mudar = useCallback((parcial: Partial<Rascunho>) => setR((a) => (a ? { ...a, ...parcial } : a)), []);
  const c = useCallback((parcial: Partial<LpConteudo>) => setR((a) => (a ? { ...a, conteudo: { ...a.conteudo, ...parcial } } : a)), []);

  /** Salva o rascunho. Com `publicar`, salva e coloca a página no ar no mesmo passo. */
  async function salvar(publicar = false) {
    if (!r || !base) return;
    const falta = publicar || dados?.pagina.publicado ? faltaParaPublicar(r.conteudo) : null;
    if (falta) {
      trocarAba("pagina");
      setBloco("formulario");
      toast.error(falta);
      return;
    }
    const corpo: Record<string, unknown> = publicar ? { publicado: true } : {};
    if (r.nome !== base.nome) corpo.nome = r.nome;
    if (r.slug !== base.slug) corpo.slug = r.slug;
    if (r.pasta_id !== base.pasta_id) corpo.pasta_id = r.pasta_id;
    if (r.modelo !== base.modelo) corpo.modelo = r.modelo;
    if (JSON.stringify(r.conteudo) !== JSON.stringify(base.conteudo) || r.modelo !== base.modelo) corpo.conteudo = r.conteudo;
    const i = r.integracoes;
    const b = base.integracoes;
    if (i.meta_pixel_id !== b.meta_pixel_id) corpo.meta_pixel_id = i.meta_pixel_id;
    if (i.meta_test_event_code !== b.meta_test_event_code) corpo.meta_test_event_code = i.meta_test_event_code;
    if (i.remover_token) corpo.meta_capi_token = "";
    else if (i.meta_capi_token.trim()) corpo.meta_capi_token = i.meta_capi_token.trim();
    if (i.webhook_url !== b.webhook_url) corpo.webhook_url = i.webhook_url;
    if (i.crm_stage_id !== b.crm_stage_id) corpo.crm_stage_id = i.crm_stage_id || null;
    setSalvando(true);
    try {
      const json = await lpApi<{ pagina: LpPagina }>(`/paginas/${id}`, "PATCH", corpo);
      setDados((d) => (d ? { ...d, pagina: json.pagina } : d));
      setR(rascunhoDe(json.pagina));
      toast.success(publicar ? "Página no ar" : json.pagina.publicado ? "Alterações publicadas" : "Rascunho salvo", publicar ? { description: lpUrlPublica(json.pagina.slug).replace(/^https:\/\//, "") } : undefined);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function alternarPublicado(valor: boolean) {
    if (!dados) return;
    try {
      const json = await lpApi<{ pagina: LpPagina }>(`/paginas/${id}`, "PATCH", { publicado: valor });
      setDados((d) => (d ? { ...d, pagina: json.pagina } : d));
      toast.success(valor ? "Página no ar" : "Página fora do ar");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível mudar");
    }
  }

  async function apagar() {
    setSalvando(true);
    try {
      await lpApi(`/paginas/${id}`, "DELETE");
      toast.success("Página excluída");
      router.push(`/landing-pages?cliente=${dados?.pagina.pasta_id ?? ""}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível excluir");
      setSalvando(false);
    }
  }

  // A prévia mostra o que o visitante vai ver: linhas ainda vazias não aparecem.
  const previa = useMemo(() => (r ? normalizarConteudo(r.conteudo, r.modelo) : null), [r]);

  if (!dados || !r || !previa) {
    return (
      <div className="dashboard-geral-bg">
        <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
          {erro ? <div className="lc-card p-8 text-center text-sm text-[var(--muted-foreground)]">{erro}</div> : <div className="lc-card h-72 animate-pulse rounded-2xl" />}
        </div>
      </div>
    );
  }

  const pagina = dados.pagina;
  const url = lpUrlPublica(pagina.slug);
  const co = r.conteudo;
  const padrao = modeloInfo(r.modelo).conteudo;
  const cores = coresDaPagina(co);
  const nDif = co.beneficios.filter((b) => b.titulo.trim()).length;
  const nPerg = co.perguntas.filter((p) => p.pergunta.trim()).length;
  const noWhatsapp = co.chamada === "whatsapp";
  const semLink = noWhatsapp && !linkDaChamada(co);
  const temLocal = Boolean(co.local_titulo || co.local_texto || co.local_pontos.some(Boolean) || co.local_imagem_url);

  return (
    <div className="dashboard-geral-bg">
      <div className="mx-auto max-w-[1400px] space-y-4 px-4 pb-10 pt-1 sm:px-6 sm:pt-3">
        {/* Cabeçalho (fica à vista ao rolar: o botão de salvar está sempre à mão) */}
        <div className="sticky top-[var(--topo-celular)] z-30 md:top-0 -mx-4 flex flex-wrap items-start justify-between gap-4 border-b border-transparent px-4 py-3 backdrop-blur-xl sm:-mx-6 sm:px-6" style={{ background: "color-mix(in srgb, var(--background) 72%, transparent)", borderImage: sujo ? "linear-gradient(90deg, transparent, rgba(245,158,11,.7), transparent) 1" : undefined }}>
          <div className="min-w-0 flex-1 space-y-1.5">
            <Link href={`/landing-pages?cliente=${pagina.pasta_id}`} className="inline-flex items-center gap-1 text-xs text-[var(--muted-foreground)] hover:text-[var(--text-title)]">
              <ArrowLeft size={13} /> {dados.pastas.find((p) => p.id === pagina.pasta_id)?.nome ?? "Landing pages"}
            </Link>
            <input aria-label="Nome da página" value={r.nome} onChange={(e) => mudar({ nome: e.target.value })} className="w-full bg-transparent text-xl font-bold tracking-tight text-[var(--text-title)] outline-none sm:text-2xl" style={{ letterSpacing: "-0.02em" }} />
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--muted-foreground)]">
              <span className="truncate">{url.replace(/^https:\/\//, "")}</span>
              {sujo && <span className="font-medium text-amber-400">Alterações não salvas</span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <EtiquetaEstado noAr={pagina.publicado} />
            {pagina.publicado ? (
              <>
                <Botao variante="sucesso" tamanho="md" icone={<UploadCloud size={14} />} carregando={salvando} disabled={!sujo} onClick={() => void salvar()}>
                  Publicar alterações
                </Botao>
                <Botao tamanho="md" icone={<ExternalLink size={14} />} href={`/lp/${pagina.slug}`} externo>
                  Ver página
                </Botao>
                <Botao tamanho="md" icone={<EyeOff size={14} />} disabled={salvando} onClick={() => void alternarPublicado(false)}>
                  Tirar do ar
                </Botao>
              </>
            ) : (
              <>
                <Botao tamanho="md" icone={<Save size={14} />} disabled={!sujo || salvando} onClick={() => void salvar()}>
                  Salvar rascunho
                </Botao>
                <Botao variante="sucesso" tamanho="md" icone={<Rocket size={14} />} carregando={salvando} onClick={() => void salvar(true)}>
                  Publicar página
                </Botao>
              </>
            )}
            <Botao
              tamanho="icone"
              className="!h-9 !w-9"
              icone={<Copy size={14} />}
              aria-label="Copiar link"
              title="Copiar link"
              onClick={() => {
                void navigator.clipboard.writeText(url);
                toast.success("Link copiado");
              }}
            />
          </div>
        </div>

        {/* Abas */}
        <div className="flex gap-1 overflow-x-auto">
          {ABAS.map(({ key, label, icon: Icon }) => (
            <button key={key} type="button" onClick={() => trocarAba(key)} className="relative flex shrink-0 items-center gap-2 rounded-xl px-4 py-2.5 text-sm transition" style={{ color: aba === key ? "var(--text-title)" : "var(--muted-foreground)" }}>
              {aba === key && <motion.span layoutId="lp-aba" aria-hidden="true" className="lc-selecao absolute inset-0 rounded-xl" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
              <Icon size={15} className="relative" />
              <span className="relative">{label}</span>
              {key === "leads" && <span className="relative rounded-full bg-[var(--card)] px-1.5 text-[11px] tabular-nums">{dados.total_leads}</span>}
            </button>
          ))}
        </div>

        {aba === "pagina" ? (
          <div className="grid gap-6 xl:grid-cols-[minmax(0,580px)_minmax(0,1fr)]">
            <div className="space-y-2.5">
              <p className="px-1 pb-1 text-xs text-[var(--muted-foreground)]">Os blocos estão na ordem em que aparecem na página. Abra um para editar; a prévia vai até ele.</p>

              <BlocoPagina id="aparencia" cor="#a78bfa" icone={Palette} titulo="Aparência" resumo={`${modeloInfo(r.modelo).nome} · cores e logomarca`} estado="ok" aberto={bloco === "aparencia"} onAbrir={abrirBloco}>
                <Grupo titulo="Modelo" dica="Os três têm os mesmos blocos; muda o visual. Trocar mantém textos e imagens.">
                  <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Modelo">
                    {LP_MODELOS.map((m) => {
                      const ativo = r.modelo === m.id;
                      return (
                        <button key={m.id} type="button" role="radio" aria-checked={ativo} title={m.indicado} onClick={() => mudar({ modelo: m.id })} className="glass-folder-card relative overflow-hidden rounded-2xl border text-left transition" style={{ opacity: ativo ? 1 : 0.65 }}>
                          <Contorno cor={ativo ? co.cor : "transparent"} forte={ativo} />
                          <div className="m-1.5 aspect-[16/10] overflow-hidden rounded-xl">
                            <MiniModelo modelo={m.id} cor={co.cor} />
                          </div>
                          <p className="px-2.5 py-2 text-xs font-semibold text-[var(--text-title)]">{m.nome}</p>
                        </button>
                      );
                    })}
                  </div>
                </Grupo>
                <Grupo titulo="Cores" dica="Cada modelo já vem com uma combinação. Troque pelas cores da marca do cliente.">
                  <CorCampo rotulo="Cor de destaque" dica="Traços, ícones, selo e detalhes" valor={co.cor} onChange={(v) => c({ cor: v || padrao.cor })} amostras={AMOSTRAS} />
                  <CorCampo rotulo="Botões de ação" dica="Botão fixo do celular e chamadas" valor={co.cor_botao} onChange={(v) => c({ cor_botao: v })} amostras={AMOSTRAS} herda={{ rotulo: "Igual ao destaque", cor: co.cor }} />
                  <CorCampo rotulo="Botão do formulário" dica="O botão que envia o cadastro" valor={co.cor_form} onChange={(v) => c({ cor_form: v })} amostras={AMOSTRAS} herda={{ rotulo: "Igual aos botões", cor: cores.botao }} />
                  <button type="button" onClick={() => c({ cor: padrao.cor, cor_botao: padrao.cor_botao, cor_form: padrao.cor_form })} className="inline-flex items-center gap-1.5 text-xs text-[var(--muted-foreground)] transition hover:text-[var(--text-title)]">
                    <RotateCcw size={12} /> Voltar às cores do modelo
                  </button>
                </Grupo>
                <Grupo titulo="Marca do cliente" dica="Aparece no topo e no rodapé. Sem logomarca, a página mostra o nome.">
                  <div className="grid gap-4 sm:grid-cols-[200px_1fr]">
                    <div>
                      <Rotulo dica="PNG sem fundo ou SVG">Logomarca</Rotulo>
                      <ImagemCampo paginaId={id} valor={co.logo_url} onChange={(u) => c({ logo_url: u })} proporcao="5 / 2" texto="Enviar logomarca" max={520} contida />
                    </div>
                    <Texto rotulo="Nome do cliente" valor={co.cliente_nome} onChange={(v) => c({ cliente_nome: v })} max={80} placeholder="Construtora Horizonte" />
                  </div>
                </Grupo>
              </BlocoPagina>

              <BlocoPagina id="hero" cor="#f59e0b" numero={1} icone={PanelTop} titulo="Primeira tela" resumo={co.titulo || "Sem título"} estado={!co.titulo ? "atencao" : co.fundo_url ? "ok" : "atencao"} aviso={!co.fundo_url ? "Sem imagem de fundo" : undefined} aberto={bloco === "hero"} onAbrir={abrirBloco}>
                <div>
                  <Rotulo dica="foto horizontal, a melhor do empreendimento">Imagem de fundo</Rotulo>
                  <ImagemCampo paginaId={id} valor={co.fundo_url} onChange={(u) => c({ fundo_url: u })} proporcao="16 / 7" texto="Enviar ou arrastar a imagem de fundo" max={1920} />
                </div>
                <Grupo titulo="Textos" dica="É o que decide se a pessoa fica: produto e benefício no título, a condição no apoio.">
                  <Texto papel="selo" rotulo="Selo acima do título" dica="opcional" valor={co.selo} onChange={(v) => c({ selo: v })} max={40} placeholder="Lançamento" />
                  <Texto papel="titulo" negrito rotulo="Título principal (headline)" valor={co.titulo} onChange={(v) => c({ titulo: v })} ideal={60} max={120} linhas={2} placeholder="2 e 3 quartos a 5 minutos da praia" />
                  <Texto papel="apoio" negrito rotulo="Linha de apoio (subheadline)" valor={co.subtitulo} onChange={(v) => c({ subtitulo: v })} ideal={110} max={220} linhas={2} placeholder="A condição e o que a pessoa recebe ao se cadastrar" />
                </Grupo>
                <Grupo titulo="Preço em destaque" dica="Dois valores lado a lado, logo abaixo da linha de apoio e de novo ao lado do formulário. Ex.: entrada e parcela, ou valor total e entrada. Vazio esconde.">
                  {[0, 1].map((i) => {
                    const item = co.precos[i] ?? { rotulo: "", valor: "" };
                    const mudarPreco = (parcial: { rotulo?: string; valor?: string }) => {
                      const lista = [0, 1].map((k) => ({ ...(co.precos[k] ?? { rotulo: "", valor: "" }), ...(k === i ? parcial : {}) }));
                      c({ precos: lista });
                    };
                    return (
                      <div key={i} className="grid grid-cols-[1fr_150px] gap-2">
                        <input className={campo} value={item.rotulo} maxLength={40} placeholder={i === 0 ? "Entrada a partir de" : "Parcelas de"} aria-label={`Rótulo do valor ${i + 1}`} onChange={(e) => mudarPreco({ rotulo: e.target.value })} />
                        <input className={`${campo} font-bold`} value={item.valor} maxLength={24} placeholder={i === 0 ? "R$ 29.900" : "R$ 899"} aria-label={`Valor ${i + 1}`} onChange={(e) => mudarPreco({ valor: e.target.value })} />
                      </div>
                    );
                  })}
                  <Texto papel="pequeno" rotulo="Observação do preço" dica="opcional" valor={co.preco_nota} onChange={(v) => c({ preco_nota: v })} max={120} placeholder="Consulte as condições." />
                </Grupo>
                <Grupo titulo="Números do imóvel" dica="Até 4, abaixo do preço. Ficha do imóvel: metragem, quartos, vagas, entrega.">
                  <ListaCampos
                    itens={co.destaques}
                    onChange={(v) => c({ destaques: v })}
                    novo={() => ({ valor: "", rotulo: "" })}
                    limite={LP_LIMITES.destaques}
                    adicionar="Adicionar número"
                    linha={(d, m) => (
                      <div className="grid grid-cols-[130px_1fr] gap-2">
                        <input className={`${campo} font-semibold`} value={d.valor} maxLength={24} placeholder="58 a 84 m²" aria-label="Número" onChange={(e) => m({ valor: e.target.value })} />
                        <input className={campo} value={d.rotulo} maxLength={40} placeholder="Plantas" aria-label="O que é" onChange={(e) => m({ rotulo: e.target.value })} />
                      </div>
                    )}
                  />
                </Grupo>
                <p className="text-[11px] text-[var(--muted-foreground)]">{noWhatsapp ? "O botão do WhatsApp também aparece aqui. Ele é configurado no bloco 5." : "O formulário também aparece aqui. Ele é configurado no bloco 5."}</p>
              </BlocoPagina>

              <BlocoPagina id="empreendimento" cor="#38bdf8" numero={2} icone={Building2} titulo="O empreendimento" resumo={co.empreendimento_titulo || "Fachada e imagens gerais"} {...estadoFotos(co.empreendimento_imagens.length, Boolean(co.empreendimento_titulo || co.empreendimento_texto))} aberto={bloco === "empreendimento"} onAbrir={abrirBloco}>
                <Grupo titulo="Textos">
                  <Texto papel="titulo" rotulo="Título do bloco" valor={co.empreendimento_titulo} onChange={(v) => c({ empreendimento_titulo: v })} ideal={50} max={100} />
                  <Texto negrito papel="apoio" rotulo="Texto" dica="duas frases bastam" valor={co.empreendimento_texto} onChange={(v) => c({ empreendimento_texto: v })} ideal={180} max={400} linhas={3} />
                </Grupo>
                <Grupo titulo="Fachada e imagens gerais" dica="Uma foto fica fixa ao lado do texto. Com duas ou mais, vira carrossel.">
                  <GaleriaCampo paginaId={id} valor={co.empreendimento_imagens} onChange={(v) => c({ empreendimento_imagens: v })} limite={LP_LIMITES.empreendimento} />
                </Grupo>
              </BlocoPagina>

              <BlocoPagina id="diferenciais" cor="#34d399" numero={3} icone={Sparkles} titulo="Diferenciais" resumo={nDif ? `${nDif} ${nDif === 1 ? "diferencial" : "diferenciais"}` : "Nenhum diferencial"} estado={nDif ? "ok" : "escondido"} aviso={nDif > 4 ? "4 é o ideal" : undefined} aberto={bloco === "diferenciais"} onAbrir={abrirBloco}>
                <Texto papel="titulo" rotulo="Título do bloco" valor={co.beneficios_titulo} onChange={(v) => c({ beneficios_titulo: v })} ideal={40} max={80} />
                <Grupo titulo="Os diferenciais" dica="Quatro pontos fortes já enfatizam o que importa. Clique no ícone para trocar.">
                  <ListaCampos
                    itens={co.beneficios}
                    onChange={(v) => c({ beneficios: v })}
                    novo={() => ({ icone: "estrela", titulo: "", texto: "" })}
                    limite={LP_LIMITES.beneficios}
                    adicionar="Adicionar diferencial"
                    linha={(b, m) => (
                      <div className="grid grid-cols-[44px_1fr] gap-2">
                        <IconeCampo valor={b.icone} onChange={(icone) => m({ icone })} />
                        <div className="space-y-1.5">
                          <input className={`${campo} font-semibold`} value={b.titulo} maxLength={60} placeholder="A 5 minutos da praia" aria-label="Diferencial" onChange={(e) => m({ titulo: e.target.value })} />
                          <input className={campo} value={b.texto} maxLength={140} placeholder="Uma frase de apoio (opcional)" aria-label="Frase de apoio" onChange={(e) => m({ texto: e.target.value })} />
                        </div>
                      </div>
                    )}
                  />
                </Grupo>
              </BlocoPagina>

              <BlocoPagina id="areas" cor="#f472b6" numero={4} icone={Images} titulo="Áreas comuns" resumo={co.galeria_titulo || "Carrossel de fotos"} {...estadoFotos(co.galeria.length, false)} aberto={bloco === "areas"} onAbrir={abrirBloco}>
                <Grupo titulo="Textos">
                  <Texto papel="titulo" rotulo="Título do bloco" valor={co.galeria_titulo} onChange={(v) => c({ galeria_titulo: v })} ideal={40} max={80} />
                  <Texto negrito papel="apoio" rotulo="Linha de apoio" dica="opcional" valor={co.galeria_texto} onChange={(v) => c({ galeria_texto: v })} ideal={90} max={200} />
                </Grupo>
                <Grupo titulo="Fotos do carrossel" dica={`Até ${LP_LIMITES.galeria}. Piscina, academia, salão, playground. A legenda aparece abaixo da foto do centro.`}>
                  <GaleriaCampo paginaId={id} valor={co.galeria} onChange={(v) => c({ galeria: v })} limite={LP_LIMITES.galeria} />
                </Grupo>
              </BlocoPagina>

              <BlocoPagina id="formulario" cor="#fb923c" numero={5} icone={noWhatsapp ? MessageCircle : ListChecks} titulo={noWhatsapp ? "Botão do WhatsApp" : "Formulário"} resumo={noWhatsapp ? co.whatsapp_botao || "Falar no WhatsApp" : `Nome, WhatsApp${co.pedir_email ? ", e-mail" : ""}${nPerg ? ` e ${nPerg} ${nPerg === 1 ? "pergunta" : "perguntas"}` : ""}`} estado={semLink ? "atencao" : "ok"} aviso={semLink ? "Falta o link" : undefined} aberto={bloco === "formulario"} onAbrir={abrirBloco}>
                <Grupo titulo="Como a pessoa fala com o corretor" dica="Vale para a primeira tela e para este bloco. Trocar guarda os textos do outro.">
                  <Segmentos
                    valor={co.chamada}
                    onChange={(chamada) => c({ chamada })}
                    opcoes={[
                      { valor: "formulario", rotulo: <span className="inline-flex items-center gap-1.5"><ListChecks size={13} /> Formulário</span> },
                      { valor: "whatsapp", rotulo: <span className="inline-flex items-center gap-1.5"><MessageCircle size={13} /> Botão do WhatsApp</span> },
                    ]}
                  />
                </Grupo>
                {noWhatsapp ? (
                  <Grupo titulo="O botão" dica="Abre a conversa direto, sem cadastro. Os contatos não entram na aba Leads; o clique vira o evento Contact no pixel.">
                    <Texto rotulo="Link do WhatsApp" dica="obrigatório para publicar" valor={co.whatsapp_link} onChange={(v) => c({ whatsapp_link: v.trim() })} max={1000} placeholder="https://wa.me/5583999999999" />
                    {co.whatsapp_link && !linkSeguro(co.whatsapp_link) && <p className="text-[11px] text-amber-400">Esse link não abre. Ele precisa começar com https:// ou wa.me/</p>}
                    <Texto papel="botao" rotulo="Texto do botão" valor={co.whatsapp_botao} onChange={(v) => c({ whatsapp_botao: v })} ideal={28} max={40} placeholder="Falar no WhatsApp" />
                    <Texto papel="pequeno" rotulo="Frase abaixo do botão" dica="opcional" valor={co.form_nota} onChange={(v) => c({ form_nota: v })} max={120} />
                  </Grupo>
                ) : (
                  <>
                    <Grupo titulo="O cartão do formulário" dica="O mesmo cartão aparece na primeira tela e neste bloco.">
                      <Texto papel="titulo" rotulo="Título do cartão" valor={co.form_titulo} onChange={(v) => c({ form_titulo: v })} ideal={40} max={80} />
                      <Texto papel="botao" rotulo="Texto do botão" dica="diga o que a pessoa recebe" valor={co.form_botao} onChange={(v) => c({ form_botao: v })} ideal={28} max={40} />
                      <Texto papel="pequeno" rotulo="Frase abaixo do botão" dica="opcional" valor={co.form_nota} onChange={(v) => c({ form_nota: v })} max={120} />
                    </Grupo>
                    <Grupo titulo="Campos" dica="Todos ficam à vista, um abaixo do outro. Nome e WhatsApp já vêm.">
                      <LinhaOpcao titulo="Pedir e-mail" descricao="Vira campo obrigatório. Só ligue se o CRM do cliente exigir." ligado={co.pedir_email} onChange={(v) => c({ pedir_email: v })} />
                      <div>
                        <Rotulo dica="cada uma vira uma lista de escolha; a resposta vai junto para o CRM">Perguntas de qualificação</Rotulo>
                        <ListaCampos
                          itens={co.perguntas}
                          onChange={(v) => c({ perguntas: v })}
                          novo={() => ({ id: `p${Date.now().toString(36)}`, pergunta: "", opcoes: ["", ""] })}
                          limite={LP_LIMITES.perguntas}
                          adicionar="Adicionar pergunta"
                          linha={(p, m) => (
                            <div className="space-y-2 rounded-xl border border-[var(--border)] p-3">
                              <input className={`${campo} font-semibold`} value={p.pergunta} maxLength={120} placeholder="Você busca para morar ou investir?" aria-label="Pergunta" onChange={(e) => m({ pergunta: e.target.value })} />
                              <ListaCampos itens={p.opcoes} onChange={(v) => m({ opcoes: v })} novo={() => ""} limite={LP_LIMITES.opcoes} adicionar="Adicionar opção" linha={(o, mo) => <input className={campo} value={o} maxLength={60} placeholder="Opção" aria-label="Opção de resposta" onChange={(e) => mo(e.target.value)} />} />
                            </div>
                          )}
                        />
                      </div>
                    </Grupo>
                  </>
                )}
                <Grupo titulo={noWhatsapp ? "Texto acima do botão" : "Texto ao lado do formulário"} dica={noWhatsapp ? "Só no bloco de chamada, mais abaixo na página." : "Só no bloco do formulário, mais abaixo na página."}>
                  <Texto papel="titulo" rotulo="Título do bloco" valor={co.final_titulo} onChange={(v) => c({ final_titulo: v })} ideal={50} max={120} />
                  <Texto negrito papel="apoio" rotulo="Linha de apoio" valor={co.final_texto} onChange={(v) => c({ final_texto: v })} ideal={110} max={200} linhas={2} />
                </Grupo>
                {!noWhatsapp && (
                  <Grupo titulo="Depois do cadastro" dica="Aparece no lugar do formulário. Com o número, a pessoa ganha um botão para chamar no WhatsApp na hora.">
                    <Texto papel="titulo" rotulo="Título" valor={co.obrigado_titulo} onChange={(v) => c({ obrigado_titulo: v })} max={80} />
                    <Texto negrito papel="apoio" rotulo="Texto" valor={co.obrigado_texto} onChange={(v) => c({ obrigado_texto: v })} ideal={120} max={240} linhas={2} />
                    <label className="block">
                      <Rotulo dica="opcional, com DDD">WhatsApp do atendimento</Rotulo>
                      <input className={campo} value={mascaraWhatsapp(co.whatsapp_numero)} inputMode="tel" placeholder="(85) 99999-9999" onChange={(e) => c({ whatsapp_numero: e.target.value.replace(/\D/g, "").slice(0, 13) })} />
                    </label>
                    <Texto rotulo="Mensagem já escrita no WhatsApp" dica="opcional" valor={co.whatsapp_mensagem} onChange={(v) => c({ whatsapp_mensagem: v })} max={240} placeholder="Olá! Acabei de me cadastrar e quero receber a tabela." />
                  </Grupo>
                )}
              </BlocoPagina>

              <BlocoPagina id="localizacao" cor="#60a5fa" numero={6} icone={MapPin} titulo="Localização" resumo={co.local_titulo || "Endereço e pontos próximos"} estado={temLocal ? "ok" : "escondido"} aberto={bloco === "localizacao"} onAbrir={abrirBloco}>
                <Grupo titulo="Textos">
                  <Texto papel="titulo" rotulo="Título do bloco" valor={co.local_titulo} onChange={(v) => c({ local_titulo: v })} ideal={40} max={80} />
                  <Texto negrito papel="apoio" rotulo="Texto" dica="opcional" valor={co.local_texto} onChange={(v) => c({ local_texto: v })} ideal={160} max={320} linhas={2} />
                </Grupo>
                <Grupo titulo="Pontos próximos" dica="Distância em minutos convence mais que o nome do bairro.">
                  <ListaCampos itens={co.local_pontos} onChange={(v) => c({ local_pontos: v })} novo={() => ""} limite={LP_LIMITES.pontos} adicionar="Adicionar ponto" linha={(p, m) => <input className={campo} value={p} maxLength={60} placeholder="5 min da praia" aria-label="Ponto próximo" onChange={(e) => m(e.target.value)} />} />
                </Grupo>
                <Grupo titulo="Mapa" dica="Uma imagem do mapa ou vista aérea, e o link para abrir no Google Maps. Imagem carrega mais rápido que mapa embutido.">
                  <ImagemCampo paginaId={id} valor={co.local_imagem_url} onChange={(u) => c({ local_imagem_url: u })} proporcao="16 / 9" texto="Enviar imagem do mapa ou vista aérea (opcional)" max={1600} />
                  <Texto rotulo="Link do Google Maps" dica="https://" valor={co.local_mapa_url} onChange={(v) => c({ local_mapa_url: v.trim() })} max={1000} placeholder="https://maps.app.goo.gl/…" />
                </Grupo>
              </BlocoPagina>

              <BlocoPagina id="rodape" cor="#94a3b8" numero={7} icone={Copyright} titulo="Rodapé e compartilhamento" resumo={co.rodape || "Logomarca e direitos"} estado="ok" aberto={bloco === "rodape"} onAbrir={abrirBloco}>
                <Grupo titulo="Rodapé" dica="A logomarca (ou o nome do cliente) e o ano entram sozinhos.">
                  <Texto negrito papel="pequeno" rotulo="Texto legal" dica="imagens ilustrativas, registro de incorporação, CRECI" valor={co.rodape} onChange={(v) => c({ rodape: v })} max={600} linhas={3} />
                  <Texto rotulo="Link da política de privacidade" dica="https://" valor={co.politica_url} onChange={(v) => c({ politica_url: v.trim() })} max={1000} />
                </Grupo>
                <Grupo titulo="Compartilhamento" dica="Como a página aparece no WhatsApp e no Google. Vazio usa o título e a linha de apoio.">
                  <Texto rotulo="Título" valor={co.seo_titulo} onChange={(v) => c({ seo_titulo: v })} ideal={60} max={70} />
                  <Texto rotulo="Descrição" valor={co.seo_descricao} onChange={(v) => c({ seo_descricao: v })} ideal={150} max={160} linhas={2} />
                </Grupo>
              </BlocoPagina>
            </div>

            <div className="hidden xl:block">
              <div className="sticky top-[76px] h-[calc(100dvh-100px)] min-h-[520px]">
                <Previa modelo={r.modelo} conteudo={previa} foco={foco} onSecao={(secao) => setBloco(secao === "hero" && bloco === "aparencia" ? "aparencia" : (secao as BlocoId))} />
              </div>
            </div>
          </div>
        ) : aba === "integracoes" ? (
          <IntegracoesTab
            pagina={pagina}
            dados={dados}
            valor={r.integracoes}
            onChange={(parcial) => mudar({ integracoes: { ...r.integracoes, ...parcial } })}
            slug={r.slug}
            onSlug={(slug) => mudar({ slug })}
            pastaId={r.pasta_id}
            onPasta={(pasta_id) => mudar({ pasta_id })}
            sujo={sujo}
            onExcluir={() => setExcluir(true)}
          />
        ) : (
          <LeadsTab dados={dados} onMudou={() => void carregar()} />
        )}
      </div>

      <ConfirmActionModal
        open={excluir}
        title="Excluir página"
        description={`"${pagina.nome}" sai do ar e os ${dados.total_leads} leads guardados nela são apagados. Não dá para desfazer.`}
        loading={salvando}
        onCancel={() => setExcluir(false)}
        onConfirm={apagar}
      />
    </div>
  );
}
