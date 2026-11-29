#!/bin/bash
# Ponte do Gideon: entrega à sessão tmux "gideon" os pedidos feitos na plataforma
# (chat e "ler dados" das telas). Roda pelo cron a cada minuto e, dentro dele,
# consulta a cada 3 segundos, para a resposta começar rápido.
#
# crontab do usuário "agentes":
#   * * * * * bash /home/agentes/agentes/ferramentas/gideon-ponte.sh
set -u
BASE="$(cd "$(dirname "$0")/.." && pwd)"
export PATH="$HOME/.local/bin:/usr/local/bin:/usr/bin:/bin"
exec 9>/tmp/gideon-ponte.lock
flock -n 9 || exit 0

PASTA="$BASE/gideon/pedidos"
mkdir -p "$PASTA" "$BASE/gideon/respostas"
FIM=$((SECONDS + 56))

while [ "$SECONDS" -lt "$FIM" ]; do
  # Sem a sessão ligada, não pega nada: a plataforma avisa que o Gideon está desligado.
  if tmux has-session -t gideon 2>/dev/null; then
    JSON="$(bash "$BASE/ferramentas/gideon.sh" pedidos 2>/dev/null)"
    printf '%s' "$JSON" | python3 -c '
import json, os, sys
pasta = sys.argv[1]
try:
    d = json.load(sys.stdin)
except Exception:
    sys.exit(0)
for p in d.get("pedidos") or []:
    with open(os.path.join(pasta, p["id"] + ".json"), "w") as f:
        json.dump(p, f, ensure_ascii=False, indent=2)
    print(p["id"], p.get("tipo", "chat"), (p.get("nome") or "alguém").replace(" ", "_"))
' "$PASTA" | while read -r ID TIPO NOME; do
      MSG="[Gideon] Novo pedido $ID ($TIPO, de $NOME). Leia pedidos/$ID.json, responda seguindo o CLAUDE.md e envie com: bash ../ferramentas/gideon.sh responder $ID respostas/$ID.json"
      tmux send-keys -t gideon -l "$MSG"
      sleep 1
      tmux send-keys -t gideon Enter
    done
    # Arquivos de pedidos e respostas com mais de 2 dias saem.
    find "$BASE/gideon/pedidos" "$BASE/gideon/respostas" -name '*.json' -mtime +2 -delete 2>/dev/null
  fi
  sleep 3
done
