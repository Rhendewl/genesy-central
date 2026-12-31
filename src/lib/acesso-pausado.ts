// Pausa de acesso com aviso na tela da pessoa. Sem "use client": usado no servidor, no middleware e na tela.

export const ROTA_ACESSO_PAUSADO = "/acesso-pausado";
export const LIMITE_TITULO_PAUSA = 80;
export const LIMITE_MENSAGEM_PAUSA = 500;

export interface MotivoDePausa {
  key: string;
  label: string;
  descricao: string;
  titulo: string;
  mensagem: string;
}

export const MOTIVOS_DE_PAUSA: MotivoDePausa[] = [
  {
    key: "pagamento", label: "Pagamento pendente", descricao: "Mensalidade ou acesso em aberto",
    titulo: "Pagamento pendente",
    mensagem: "Seu acesso está pausado porque há um pagamento em aberto. Assim que ele for confirmado, liberamos sua entrada. Seus dados continuam guardados.",
  },
  {
    key: "manutencao", label: "Plataforma em manutenção", descricao: "Ajuste técnico temporário",
    titulo: "Plataforma em manutenção",
    mensagem: "Estamos fazendo ajustes na plataforma e seu acesso volta assim que terminarmos. Seus dados continuam guardados.",
  },
  {
    key: "contrato", label: "Contrato encerrado", descricao: "Período contratado terminou",
    titulo: "Seu período de acesso terminou",
    mensagem: "O período contratado chegou ao fim. Para continuar usando a plataforma, fale com a Genesy sobre a renovação.",
  },
  {
    key: "cadastro", label: "Cadastro incompleto", descricao: "Falta algum dado ou documento",
    titulo: "Falta completar seu cadastro",
    mensagem: "Precisamos de algumas informações suas para liberar o acesso. Fale com a Genesy para concluir o cadastro.",
  },
  {
    key: "afastamento", label: "Férias ou afastamento", descricao: "Pausa combinada com a pessoa",
    titulo: "Seu acesso está em pausa",
    mensagem: "Seu acesso está pausado durante o período combinado. Quando você voltar, liberamos sua entrada. Seus dados continuam guardados.",
  },
  {
    key: "revisao", label: "Acesso em revisão", descricao: "Verificação de segurança ou de permissões",
    titulo: "Seu acesso está em revisão",
    mensagem: "Estamos revisando as permissões da sua conta. Fale com a Genesy se precisar entrar com urgência.",
  },
  { key: "outro", label: "Outro motivo", descricao: "Você escreve o aviso", titulo: "", mensagem: "" },
];

export const motivoDePausa = (key: string | null | undefined) => MOTIVOS_DE_PAUSA.find((motivo) => motivo.key === key);

export interface PausaDeAcesso { motivo: string; titulo: string; mensagem: string }

/** Confere o que veio da tela. Devolve a mensagem de erro quando algo falta. */
export function lerPausa(valor: unknown): PausaDeAcesso | { erro: string } {
  const bruto = (valor && typeof valor === "object" ? valor : {}) as Record<string, unknown>;
  const motivo = motivoDePausa(typeof bruto.motivo === "string" ? bruto.motivo : null);
  if (!motivo) return { erro: "Escolha o motivo da pausa" };
  const titulo = typeof bruto.titulo === "string" ? bruto.titulo.trim() : "";
  const mensagem = typeof bruto.mensagem === "string" ? bruto.mensagem.trim() : "";
  if (!titulo || !mensagem) return { erro: "Escreva o título e a mensagem do aviso" };
  if (titulo.length > LIMITE_TITULO_PAUSA || mensagem.length > LIMITE_MENSAGEM_PAUSA) return { erro: "O aviso ficou longo demais" };
  return { motivo: motivo.key, titulo, mensagem };
}

interface PerfilDeAcesso { is_active: boolean | null; pausado_em?: string | null }

export function situacaoDeAcesso(perfis: readonly PerfilDeAcesso[] | null | undefined): "ativo" | "pausado" | "sem_acesso" {
  if ((perfis ?? []).some((perfil) => perfil.is_active)) return "ativo";
  return (perfis ?? []).some((perfil) => perfil.pausado_em) ? "pausado" : "sem_acesso";
}
