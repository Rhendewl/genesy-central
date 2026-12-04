"use client";

import { useId, useState } from "react";
import { Check, ChevronRight, Loader2, MessageCircle } from "lucide-react";
import { linkWhatsapp, mascaraWhatsapp, telefoneValido, type LpConteudo } from "@/lib/lp/types";
import { idsMeta, lerOrigem, rastrear } from "./rastreio";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Formulário em etapas: cada pergunta de qualificação é um toque; o contato
 * vem por último. Na prévia do editor nada é enviado.
 */
export function LpFormulario({ slug, conteudo, previa = false }: { slug: string; conteudo: LpConteudo; previa?: boolean }) {
  const perguntas = conteudo.perguntas.filter((p) => p.pergunta && p.opcoes.length >= 2);
  const total = perguntas.length + 1;
  const base = useId();
  const [etapa, setEtapa] = useState(0);
  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [email, setEmail] = useState("");
  const [armadilha, setArmadilha] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState(false);

  const atual = Math.min(etapa, perguntas.length);
  const pergunta = perguntas[atual];

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setErro(null);
    if (nome.trim().length < 2) return setErro("Informe seu nome.");
    if (!telefoneValido(whatsapp)) return setErro("Informe seu WhatsApp com DDD.");
    if (conteudo.pedir_email && !EMAIL.test(email.trim())) return setErro("Informe um e-mail válido.");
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
      <div className="lp-form" id="cadastro" role="status">
        <div className="lp-obrigado">
          <span className="lp-obrigado-icone">
            <Check size={28} strokeWidth={2.5} aria-hidden="true" />
          </span>
          <h3>{conteudo.obrigado_titulo}</h3>
          {conteudo.obrigado_texto && <p>{conteudo.obrigado_texto}</p>}
          {whats && (
            <a className="lp-btn lp-btn-cheio lp-btn-whats" href={whats} target="_blank" rel="noopener noreferrer">
              <MessageCircle size={20} aria-hidden="true" /> Chamar no WhatsApp agora
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <form className="lp-form" id="cadastro" onSubmit={enviar} noValidate>
      {conteudo.form_titulo && <h2 className="lp-form-titulo">{conteudo.form_titulo}</h2>}
      {total > 1 && (
        <div className="lp-form-progresso" aria-hidden="true">
          <span className="lp-form-trilho">
            <span style={{ width: `${((atual + 1) / total) * 100}%` }} />
          </span>
          <span>
            {atual + 1} de {total}
          </span>
        </div>
      )}

      {pergunta ? (
        <div role="radiogroup" aria-labelledby={`${base}-p`}>
          <p className="lp-form-pergunta" id={`${base}-p`}>
            {pergunta.pergunta}
          </p>
          <div className="lp-form-opcoes">
            {pergunta.opcoes.map((opcao) => (
              <button
                key={opcao}
                type="button"
                role="radio"
                aria-checked={respostas[pergunta.id] === opcao}
                className="lp-opcao"
                onClick={() => {
                  setRespostas((r) => ({ ...r, [pergunta.id]: opcao }));
                  setEtapa(atual + 1);
                }}
              >
                {opcao}
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="lp-campos">
            <label className="lp-campo">
              <span>Seu nome</span>
              <input value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" maxLength={120} placeholder="Como podemos chamar você?" />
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
            <input className="lp-armadilha" tabIndex={-1} autoComplete="off" aria-hidden="true" value={armadilha} onChange={(e) => setArmadilha(e.target.value)} name="site" />
          </div>
          {erro && (
            <p className="lp-form-erro" role="alert">
              {erro}
            </p>
          )}
          <button type="submit" className="lp-btn lp-btn-cheio" disabled={enviando}>
            {enviando && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
            {enviando ? "Enviando…" : conteudo.form_botao}
          </button>
          {(conteudo.form_nota || conteudo.politica_url) && (
            <p className="lp-form-nota">
              {conteudo.form_nota}{" "}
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
        </>
      )}
      {atual > 0 && (
        <button type="button" className="lp-form-voltar" onClick={() => setEtapa(atual - 1)}>
          Voltar
        </button>
      )}
    </form>
  );
}
