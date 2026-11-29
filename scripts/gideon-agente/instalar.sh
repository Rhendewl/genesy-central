#!/bin/bash
# Instala a sessão do Gideon no servidor dos agentes (usuário "agentes").
# Rode a partir desta pasta (scripts/gideon-agente): bash instalar.sh
# O conector é copiado da configuração do Alfred. Se preferir, passe o segredo: GENESY_MCP_SECRET='...' bash instalar.sh
# Pode rodar de novo: só atualiza os arquivos e não duplica nada.
set -eu
AQUI="$(cd "$(dirname "$0")" && pwd)"
BASE="${AGENTES_BASE:-/home/agentes/agentes}"
URL_APP="${GENESY_URL:-https://dash.genesycompany.com}"

[ -f "$BASE/esteira.env" ] || { echo "Falta $BASE/esteira.env (o mesmo da Esteira)."; exit 1; }

mkdir -p "$BASE/gideon/pedidos" "$BASE/gideon/respostas" "$BASE/gideon/.claude" "$BASE/ferramentas"
cp "$AQUI/CLAUDE.md" "$BASE/gideon/CLAUDE.md"
cp "$AQUI/settings.json" "$BASE/gideon/.claude/settings.json"
cp "$AQUI/gideon.sh" "$AQUI/gideon-ponte.sh" "$AQUI/agente.sh" "$BASE/ferramentas/"
chmod 700 "$BASE/ferramentas/gideon.sh" "$BASE/ferramentas/gideon-ponte.sh" "$BASE/ferramentas/agente.sh"

# Conector da Genesy só para esta sessão, marcado como Gideon (lançamentos viram proposta).
# Sem GENESY_MCP_SECRET, copia a configuração que o Alfred já usa (o segredo não aparece).
if [ -n "${GENESY_MCP_SECRET:-}" ]; then
  python3 - "$BASE/gideon/.mcp.json" "$URL_APP" <<'PY'
import json, os, sys
caminho, url = sys.argv[1], sys.argv[2]
cfg = {"mcpServers": {"genesy": {"type": "http", "url": url + "/api/mcp",
       "headers": {"Authorization": "Bearer " + os.environ["GENESY_MCP_SECRET"], "X-Genesy-Agente": "gideon"}}}}
with open(caminho, "w") as f:
    json.dump(cfg, f, indent=2)
os.chmod(caminho, 0o600)
PY
  echo "Conector configurado em $BASE/gideon/.mcp.json"
else
  python3 "$AQUI/achar-conector.py" "$BASE" "$BASE/gideon/.mcp.json" || exit 1
fi

# Ponte pelo cron (a cada minuto; dentro dele, consulta a cada 3 s).
LINHA="* * * * * bash $BASE/ferramentas/gideon-ponte.sh"
( crontab -l 2>/dev/null | grep -vF "gideon-ponte.sh"; echo "$LINHA" ) | crontab -

# Sessão tmux "gideon".
# Sessão já ligada: reinicia para carregar o CLAUDE.md novo (a pasta já foi aceita antes).
if tmux has-session -t gideon 2>/dev/null; then
  tmux kill-session -t gideon
  sleep 1
  if tmux new-session -d -s gideon -c "$BASE/gideon" "claude"; then
    echo "Sessão gideon reiniciada com as instruções novas."
  else
    echo "Não consegui religar a sessão tmux gideon. Ligue com: tmux new-session -d -s gideon -c $BASE/gideon claude"
  fi
else
  if tmux new-session -d -s gideon -c "$BASE/gideon" "claude"; then
    echo "Sessão gideon ligada. Na primeira vez, entre nela (tmux attach -t gideon), aceite a pasta e o conector e saia com Ctrl+B D."
  else
    echo "Não consegui ligar a sessão tmux gideon. Ligue com: tmux new-session -d -s gideon -c $BASE/gideon claude"
  fi
fi
echo "Pronto."
