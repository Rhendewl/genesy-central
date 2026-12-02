export default function AssistaNaoEncontrado() {
  return (
    <div className="av-root flex items-center justify-center px-6 text-center">
      <div className="max-w-sm space-y-2">
        <h1 className="text-xl font-semibold">Link não encontrado</h1>
        <p className="text-sm" style={{ color: "var(--av-muted)" }}>
          Confira se o endereço está completo. Se você se inscreveu, use o link que chegou no seu WhatsApp ou e-mail.
        </p>
      </div>
    </div>
  );
}
