#!/bin/bash
# Conversa da plataforma com os agentes (Alfred, Bruce).
# Instalado no servidor dos agentes em /home/agentes/agentes/ferramentas/agente.sh
#
# Uso (a partir da pasta do agente):
#   bash ../ferramentas/agente.sh responder <alfred|bruce> <id> "<texto>"   responde a uma mensagem da plataforma
#   bash ../ferramentas/agente.sh enviar <alfred|bruce> "<texto>"            escreve na conversa por iniciativa (ex.: "feito")
#   bash ../ferramentas/agente.sh mensagens alfred bruce                     pega as pendentes (usado pela ponte)
#
# Usa o mesmo ../esteira.env da Esteira. Nunca imprime o segredo.
set -u
BASE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$BASE/esteira.env"
[ -f "$ENV_FILE" ] || { echo "agente: $ENV_FILE não existe"; exit 1; }
URL="$(grep -m1 '^ESTEIRA_URL=' "$ENV_FILE" | cut -d= -f2-)"
SEGREDO="$(grep -m1 '^ESTEIRA_AGENT_SECRET=' "$ENV_FILE" | cut -d= -f2-)"
[ -n "$URL" ] && [ -n "$SEGREDO" ] || { echo "agente: esteira.env incompleto"; exit 1; }

ACAO="${1:-}"; shift || true
case "$ACAO" in
  mensagens)
    ROTA="mensagens"
    CORPO="$(python3 -c 'import json,sys; print(json.dumps({"agentes": sys.argv[1:]}))' "$@")" ;;
  responder)
    [ $# -ge 3 ] || { echo "uso: agente.sh responder <agente> <id> \"<texto>\"" >&2; exit 2; }
    ROTA="responder"
    CORPO="$(python3 -c 'import json,sys; print(json.dumps({"agente": sys.argv[1], "responde_a": sys.argv[2], "texto": sys.argv[3]}, ensure_ascii=False))' "$1" "$2" "$3")" ;;
  enviar)
    [ $# -ge 2 ] || { echo "uso: agente.sh enviar <agente> \"<texto>\"" >&2; exit 2; }
    ROTA="responder"
    CORPO="$(python3 -c 'import json,sys; print(json.dumps({"agente": sys.argv[1], "texto": sys.argv[2]}, ensure_ascii=False))' "$1" "$2")" ;;
  *) echo "uso: agente.sh responder <agente> <id> \"<texto>\" | enviar <agente> \"<texto>\" | mensagens <agentes...>" >&2; exit 2 ;;
esac

HDR="$(mktemp)"; trap 'rm -f "$HDR"' EXIT; chmod 600 "$HDR"
printf 'Authorization: Bearer %s\nContent-Type: application/json\n' "$SEGREDO" > "$HDR"
RESP="$(curl -sS --max-time 20 -w '\n%{http_code}' -X POST -H @"$HDR" --data-binary "$CORPO" "$URL/api/agentes/agente/$ROTA" 2>&1)"
CODIGO="$(printf '%s' "$RESP" | tail -n1)"; SAIDA="$(printf '%s' "$RESP" | sed '$d')"
case "$CODIGO" in
  2??) printf '%s\n' "$SAIDA"; exit 0 ;;
  400) echo "agente: recusado, corrija e envie de novo: $SAIDA"; exit 1 ;;
  *)   echo "agente: plataforma indisponível (HTTP $CODIGO)"; exit 1 ;;
esac
