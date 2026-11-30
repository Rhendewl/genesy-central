"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, KeyRound, Loader2, Plus, RefreshCw, Search, Trash2, UserRound, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/Switch";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import type { MembroAluno, MembroCurso } from "@/lib/membros/types";
import { AdminModal, adminApi, Field, inputClass } from "./shared";

type AlunoLinha = MembroAluno & { cursos: string[]; aulas_concluidas: number };

const MEMBROS_URL = "https://membros.genesycompany.com";

function gerarSenha() {
  const letras = "abcdefghjkmnpqrstuvwxyz";
  const maiusculas = "ABCDEFGHJKMNPQRSTUVWXYZ";
  const numeros = "23456789";
  const random = (max: number) => {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return buffer[0] % max;
  };
  const pick = (set: string) => set[random(set.length)];
  return [pick(maiusculas), pick(letras), pick(letras), pick(letras), pick(numeros), pick(numeros), pick(letras), pick(maiusculas), pick(letras), pick(numeros)].join("");
}

function mensagemAcesso(nome: string, email: string, senha: string) {
  return [
    `Olá, ${nome.split(" ")[0]}! Seu acesso à área de membros da Genesy está pronto.`,
    "",
    `Acesse: ${MEMBROS_URL}`,
    `E-mail: ${email}`,
    `Senha: ${senha}`,
    "",
    "No primeiro acesso, troque a senha em “Minha conta e senha”.",
  ].join("\n");
}

function dataCurta(iso: string | null) {
  if (!iso) return "Nunca";
  return new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "America/Fortaleza" }).format(new Date(iso));
}

function CursosCheckboxes({ cursos, value, onChange }: { cursos: MembroCurso[]; value: string[]; onChange: (ids: string[]) => void }) {
  if (cursos.length === 0) return <p className="text-xs text-[var(--muted-foreground)]">Crie uma formação na aba Conteúdo para liberar ao aluno.</p>;
  return (
    <div className="grid gap-1.5">
      {cursos.map((curso) => {
        const marcado = value.includes(curso.id);
        return (
          <button
            key={curso.id}
            type="button"
            onClick={() => onChange(marcado ? value.filter((id) => id !== curso.id) : [...value, curso.id])}
            className="flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm transition"
            style={{ borderColor: marcado ? "rgba(255,255,255,0.3)" : "var(--border)", background: marcado ? "var(--hover)" : "transparent" }}
          >
            <span
              className="grid h-5 w-5 shrink-0 place-items-center rounded-md border"
              style={{ borderColor: marcado ? "transparent" : "var(--border)", background: marcado ? "linear-gradient(130deg,#f5f5f5,#a7adb5)" : "transparent", color: "#08090a" }}
            >
              {marcado && <Check size={13} strokeWidth={3} />}
            </span>
            <span className="min-w-0 flex-1 truncate text-[var(--text-title)]">{curso.titulo}</span>
            {!curso.publicado && <span className="text-[10px] uppercase tracking-wider text-amber-500">Rascunho</span>}
          </button>
        );
      })}
    </div>
  );
}

function Credenciais({ nome, email, senha }: { nome: string; email: string; senha: string }) {
  const [copiado, setCopiado] = useState(false);
  const texto = mensagemAcesso(nome, email, senha);
  return (
    <div className="grid gap-3">
      <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4 text-sm">
        <p className="font-semibold text-emerald-400">Acesso pronto. Envie estes dados ao aluno:</p>
        <dl className="mt-3 grid grid-cols-[70px_minmax(0,1fr)] gap-y-1.5 text-[var(--text-title)]">
          <dt className="text-[var(--muted-foreground)]">Endereço</dt>
          <dd className="break-all">{MEMBROS_URL}</dd>
          <dt className="text-[var(--muted-foreground)]">E-mail</dt>
          <dd className="break-all">{email}</dd>
          <dt className="text-[var(--muted-foreground)]">Senha</dt>
          <dd className="font-mono tracking-wide">{senha}</dd>
        </dl>
      </div>
      <Button
        variant="outline"
        icon={copiado ? <Check /> : <Copy />}
        onClick={async () => {
          await navigator.clipboard.writeText(texto);
          setCopiado(true);
          setTimeout(() => setCopiado(false), 2000);
        }}
      >
        {copiado ? "Mensagem copiada" : "Copiar mensagem para o WhatsApp"}
      </Button>
      <p className="text-[11px] text-[var(--muted-foreground)]">Por segurança, esta senha não fica visível depois que você fechar a janela. Se precisar, gere outra em “Editar”.</p>
    </div>
  );
}

export function AlunosTab({ cursos }: { cursos: MembroCurso[] }) {
  const [alunos, setAlunos] = useState<AlunoLinha[] | null>(null);
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);
  const [editar, setEditar] = useState<AlunoLinha | null>(null);
  const [excluir, setExcluir] = useState<AlunoLinha | null>(null);
  const [excluindo, setExcluindo] = useState(false);

  // Formulário de criação
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState(gerarSenha());
  const [cursosNovo, setCursosNovo] = useState<string[]>([]);
  const [criando, setCriando] = useState(false);
  const [criado, setCriado] = useState<{ nome: string; email: string; senha: string } | null>(null);

  // Edição
  const [editNome, setEditNome] = useState("");
  const [editCursos, setEditCursos] = useState<string[]>([]);
  const [editAtivo, setEditAtivo] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [novaSenha, setNovaSenha] = useState<string | null>(null);
  const [gerandoSenha, setGerandoSenha] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const { alunos: lista } = await adminApi<{ alunos: AlunoLinha[] }>("/alunos");
      setAlunos(lista);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível carregar os alunos");
      setAlunos([]);
    }
  }, []);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const nomesCursos = useMemo(() => new Map(cursos.map((curso) => [curso.id, curso.titulo])), [cursos]);
  const filtrados = (alunos ?? []).filter((aluno) => {
    const termo = busca.trim().toLowerCase();
    return !termo || aluno.nome.toLowerCase().includes(termo) || aluno.email.toLowerCase().includes(termo);
  });

  function abrirNovo() {
    setNome("");
    setEmail("");
    setSenha(gerarSenha());
    setCursosNovo(cursos.length === 1 ? [cursos[0].id] : []);
    setCriado(null);
    setNovo(true);
  }

  async function criar() {
    setCriando(true);
    try {
      const result = await adminApi<{ aluno: AlunoLinha; senha: string }>("/alunos", "POST", { nome, email, senha, cursos: cursosNovo });
      setCriado({ nome: result.aluno.nome, email: result.aluno.email, senha: result.senha });
      void carregar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível criar o aluno");
    } finally {
      setCriando(false);
    }
  }

  function abrirEditar(aluno: AlunoLinha) {
    setEditar(aluno);
    setEditNome(aluno.nome);
    setEditCursos(aluno.cursos);
    setEditAtivo(aluno.ativo);
    setNovaSenha(null);
  }

  async function salvarEdicao() {
    if (!editar) return;
    setSalvando(true);
    try {
      await adminApi(`/alunos/${editar.id}`, "PATCH", { nome: editNome, cursos: editCursos, ativo: editAtivo });
      toast.success("Aluno atualizado");
      setEditar(null);
      void carregar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível salvar");
    } finally {
      setSalvando(false);
    }
  }

  async function redefinirSenha() {
    if (!editar) return;
    setGerandoSenha(true);
    try {
      const senhaGerada = gerarSenha();
      await adminApi(`/alunos/${editar.id}`, "PATCH", { senha: senhaGerada });
      setNovaSenha(senhaGerada);
      void carregar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível redefinir");
    } finally {
      setGerandoSenha(false);
    }
  }

  async function confirmarExclusao() {
    if (!excluir) return;
    setExcluindo(true);
    try {
      await adminApi(`/alunos/${excluir.id}`, "DELETE");
      toast.success("Aluno removido");
      setExcluir(null);
      void carregar();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível remover");
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="relative sm:w-80">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <input className={`${inputClass} pl-9`} placeholder="Buscar por nome ou e-mail" value={busca} onChange={(event) => setBusca(event.target.value)} />
        </label>
        <span className="text-xs text-[var(--muted-foreground)]">{alunos ? `${alunos.length} ${alunos.length === 1 ? "aluno" : "alunos"}` : ""}</span>
        <Button className="sm:ml-auto" icon={<Plus />} onClick={abrirNovo}>Novo aluno</Button>
      </div>

      <div className="lc-card overflow-hidden !p-0">
        {alunos === null ? (
          <div className="flex items-center justify-center gap-2 p-10 text-sm text-[var(--muted-foreground)]"><Loader2 size={16} className="animate-spin" /> Carregando alunos</div>
        ) : filtrados.length === 0 ? (
          <div className="flex flex-col items-center gap-2 p-12 text-center">
            <Users size={24} className="text-[var(--muted-foreground)]" />
            <p className="text-sm text-[var(--text-title)]">{alunos.length ? "Nenhum aluno encontrado" : "Nenhum aluno ainda"}</p>
            <p className="text-xs text-[var(--muted-foreground)]">Crie o acesso com e-mail e senha e envie ao aluno.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-[11px] uppercase tracking-wider text-[var(--muted-foreground)]">
                  <th className="px-4 py-3 font-semibold">Aluno</th>
                  <th className="px-4 py-3 font-semibold">Formações</th>
                  <th className="px-4 py-3 font-semibold">Aulas concluídas</th>
                  <th className="px-4 py-3 font-semibold">Último acesso</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtrados.map((aluno) => (
                  <tr key={aluno.id} className="border-b border-[var(--border)] last:border-b-0 hover:bg-[var(--hover)]">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--hover)] text-[var(--muted-foreground)]"><UserRound size={15} /></span>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[var(--text-title)]">{aluno.nome}</p>
                          <p className="truncate text-xs text-[var(--muted-foreground)]">{aluno.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[240px] px-4 py-3 text-xs text-[var(--muted-foreground)]">
                      {aluno.cursos.length ? aluno.cursos.map((id) => nomesCursos.get(id) ?? "—").join(", ") : <span className="text-amber-500">Nenhuma</span>}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-[var(--text-title)]">{aluno.aulas_concluidas}</td>
                    <td className="px-4 py-3 text-xs text-[var(--muted-foreground)]">
                      {dataCurta(aluno.ultimo_acesso_em)}
                      {!aluno.senha_alterada_em && <span className="mt-0.5 block text-[10px] text-amber-500">Senha provisória</span>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: aluno.ativo ? "#34d399" : "#f87171", background: aluno.ativo ? "rgba(52,211,153,0.08)" : "rgba(248,113,113,0.08)" }}>
                        {aluno.ativo ? "Ativo" : "Bloqueado"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="outline" onClick={() => abrirEditar(aluno)}>Editar</Button>
                        <Button size="icon-sm" variant="ghost" aria-label="Remover aluno" onClick={() => setExcluir(aluno)}><Trash2 /></Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Novo aluno */}
      <AdminModal
        open={novo}
        onClose={() => setNovo(false)}
        title={criado ? "Aluno criado" : "Novo aluno"}
        subtitle={criado ? undefined : "O aluno entra com este e-mail e senha e pode trocar a senha depois."}
        width="max-w-lg"
        footer={
          criado ? (
            <Button size="sm" onClick={() => setNovo(false)}>Concluir</Button>
          ) : (
            <>
              <Button variant="outline" size="sm" onClick={() => setNovo(false)}>Cancelar</Button>
              <Button size="sm" loading={criando} disabled={!nome.trim() || !email.trim() || senha.length < 8} onClick={() => void criar()}>Criar acesso</Button>
            </>
          )
        }
      >
        {criado ? (
          <Credenciais {...criado} />
        ) : (
          <div className="grid gap-4">
            <Field label="Nome">
              <input className={inputClass} value={nome} onChange={(event) => setNome(event.target.value)} placeholder="Nome completo" autoFocus />
            </Field>
            <Field label="E-mail de acesso">
              <input className={inputClass} type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="aluno@email.com" />
            </Field>
            <Field label="Senha provisória" hint="Mínimo de 8 caracteres. Gere uma automática ou digite a sua.">
              <div className="flex gap-2">
                <input className={`${inputClass} font-mono`} value={senha} onChange={(event) => setSenha(event.target.value.trim())} />
                <Button variant="outline" size="icon-lg" className="h-10 w-10 shrink-0" aria-label="Gerar outra senha" onClick={() => setSenha(gerarSenha())}><RefreshCw /></Button>
              </div>
            </Field>
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">Formações liberadas</span>
              <CursosCheckboxes cursos={cursos} value={cursosNovo} onChange={setCursosNovo} />
            </div>
          </div>
        )}
      </AdminModal>

      {/* Editar aluno */}
      <AdminModal
        open={!!editar}
        onClose={() => setEditar(null)}
        title="Editar aluno"
        subtitle={editar?.email}
        width="max-w-lg"
        footer={
          <>
            <Button variant="outline" size="sm" onClick={() => setEditar(null)}>Cancelar</Button>
            <Button size="sm" loading={salvando} onClick={() => void salvarEdicao()}>Salvar</Button>
          </>
        }
      >
        {editar && (
          <div className="grid gap-5">
            <Field label="Nome">
              <input className={inputClass} value={editNome} onChange={(event) => setEditNome(event.target.value)} />
            </Field>
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-title)]">Formações liberadas</span>
              <CursosCheckboxes cursos={cursos} value={editCursos} onChange={setEditCursos} />
            </div>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-3 py-3">
              <div>
                <p className="text-sm text-[var(--text-title)]">Acesso ativo</p>
                <p className="text-[11px] text-[var(--muted-foreground)]">Desligado, o aluno não consegue entrar.</p>
              </div>
              <Switch checked={editAtivo} onChange={setEditAtivo} label="Acesso ativo" />
            </div>
            <div className="rounded-xl border border-[var(--border)] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm text-[var(--text-title)]">Senha</p>
                  <p className="text-[11px] text-[var(--muted-foreground)]">{editar.senha_alterada_em ? "O aluno já criou a própria senha." : "Ainda usa a senha provisória."}</p>
                </div>
                <Button size="sm" variant="outline" icon={<KeyRound />} loading={gerandoSenha} onClick={() => void redefinirSenha()}>Gerar nova senha</Button>
              </div>
              {novaSenha && <div className="mt-3"><Credenciais nome={editNome} email={editar.email} senha={novaSenha} /></div>}
            </div>
          </div>
        )}
      </AdminModal>

      <ConfirmActionModal
        open={!!excluir}
        title={`Remover ${excluir?.nome ?? "aluno"}?`}
        description="O login e todo o progresso do aluno serão apagados. Para só bloquear o acesso, use Editar → Acesso ativo."
        confirmLabel="Remover"
        loading={excluindo}
        onCancel={() => setExcluir(null)}
        onConfirm={confirmarExclusao}
      />
    </div>
  );
}
