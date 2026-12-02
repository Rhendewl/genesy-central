export default function AssistaInicio() {
  return (
    <div className="av-root flex items-center justify-center px-6 text-center">
      <div className="max-w-sm space-y-2">
        <h1 className="text-xl font-semibold">Nenhuma transmissão aqui</h1>
        <p className="text-sm" style={{ color: "var(--av-muted)" }}>
          Use o link de inscrição que você recebeu para entrar na sessão.
        </p>
      </div>
    </div>
  );
}
