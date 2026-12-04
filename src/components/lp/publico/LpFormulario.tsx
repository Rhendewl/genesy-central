"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, Loader2, MessageCircle } from "lucide-react";
import { Rico } from "@/lib/lp/rico";
import { linkWhatsapp, mascaraWhatsapp, telefoneValido, type LpConteudo } from "@/lib/lp/types";
import { idsMeta, lerOrigem, rastrear } from "./rastreio";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Formulário convencional: todos os campos à vista, as perguntas de
 * qualificação como listas de escolha. Aparece duas vezes na página (primeira
 * tela e bloco do formulário); `ancora` é o id de cada uma. Na prévia do
 * editor nada é enviado.
 */
export function LpFormulario({ slug, conteudo, ancora, titulo, previa = false }: { slug: string; conteudo: LpConteudo; ancora: string; titulo?: string; previa?: boolean }) {
  const perguntas = conteudo.perguntas.filter((p) => p.pergunta && p.opcoes.length >= 2);
  const base = useId();
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [armadilha, setArmadilha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (nome.trim().length < 2) return setErro("Informe seu nome.");
    if (!telefoneValido(whatsapp)) return setErro("Informe seu WhatsApp com DDD.");
    if (conteudo.pedir_email && !EMAIL.test(email.trim())) return setErro("Informe um e-mail válido.");
    const semResposta = perguntas.find((p) => !respostas[p.id]);
    if (semResposta) return setErro(`Escolha uma opção em "${semResposta.pergunta}".`);
    if (previa) return setEnviado(true);
    setEnviando(true);
    try {
      const origem = lerOrigem(slug);
      const eventoId = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const resposta = await fetch(`/api/lp/${slug}/lead`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome, whatsapp, email: email.trim() || null, respostas, origem, evento_id: eventoId, site: armadilha, ...idsMeta(origem) }),
      });
      const json = (await resposta.json().catch(() => ({}))) as { error?: string; repetido?: boolean };
      if (!resposta.ok) throw new Error(json.error ?? "Não foi possível enviar agora. Tente de novo.");
      if (!json.repetido) rastrear("Lead", eventoId);
      setEnviado(true);
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível enviar agora. Tente de novo.");
    } finally {
      setEnviando(false);
    }
  }

  if (enviado) {
    const whats = linkWhatsapp(conteudo.whatsapp_numero, conteudo.whatsapp_mensagem);
    return (
      <div className="lp-form" id={ancora} role="status">
        <div className="lp-obrigado">
          <span className="lp-obrigado-icone">
            <Check size={28} strokeWidth={2} aria-hidden="true" />
          </span>
          <h3>{conteudo.obrigado_titulo}</h3>
          {conteudo.obrigado_texto && (
            <p>
              <Rico texto={conteudo.obrigado_texto} />
            </p>
          )}
          {whats && (
            <a className="lp-btn lp-btn-cheio lp-btn-whats" href={whats} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden="true" /> Chamar no WhatsApp agora
            </a>
          )}
        </div>
      </div>
    );
  }

  const tituloForm = titulo ?? conteudo.form_titulo;
  return (
    <form className="lp-form" id={ancora} onSubmit={enviar} noValidate>
      {tituloForm && <h2 className="lp-form-titulo">{tituloForm}</h2>}
      <div className="lp-campos">
        <label className="lp-campo">
          <span>Nome</span>
          <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" maxLength={120} placeholder="Seu nome" />
        </label>
        <label className="lp-campo">
          <span>WhatsApp</span>
          <input value={whatsapp} onChange={(e) => setWhatsapp(mascaraWhatsapp(e.target.value))} type="tel" inputMode="tel" autoComplete="tel-national" placeholder="(85) 99999-9999" />
        </label>
        {conteudo.pedir_email && (
          <label className="lp-campo">
            <span>E-mail</span>
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" maxLength={200} placeholder="voce@email.com" />
          </label>
        )}
        {perguntas.map((p) => (
          <label className="lp-campo" key={p.id} htmlFor={`${base}-${p.id}`}>
            <span>{p.pergunta}</span>
            <span className="lp-select">
              <select id={`${base}-${p.id}`} value={respostas[p.id] ?? ""} data-vazio={!respostas[p.id]} onChange={(e) => setRespostas((r) => ({ ...r, [p.id]: e.target.value }))}>
                <option value="" disabled>
                  Selecione
                </option>
                {p.opcoes.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} aria-hidden="true" />
            </span>
          </label>
        ))}
        <input className="lp-armadilha" tabIndex={-1} autoComplete="off" aria-hidden="true" value={armadilha} onChange={(e) => setArmadilha(e.target.value)} name="site" />
      </div>
      {erro && (
        <p className="lp-form-erro" role="alert">
          {erro}
        </p>
      )}
      <button type="submit" className="lp-btn lp-btn-cheio lp-btn-form" disabled={enviando}>
        {enviando && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
        {enviando ? "Enviando…" : conteudo.form_botao}
      </button>
      {(conteudo.form_nota || conteudo.politica_url) && (
        <p className="lp-form-nota">
          <Rico texto={conteudo.form_nota} />{" "}
          {conteudo.politica_url && (
            <>
              Ao enviar, você aceita a{" "}
              <a href={conteudo.politica_url} target="_blank" rel="noopener noreferrer">
                política de privacidade
              </a>
              .
            </>
          )}
        </p>
      )}
    </form>
  );
}
