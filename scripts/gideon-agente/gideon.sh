#!/bin/bash
# Gideon: a sessão "gideon" (Claude Code) conversa com a plataforma por aqui.
# Instalado no servidor dos agentes em /home/agentes/agentes/ferramentas/gideon.sh
#
# Uso (a partir da pasta gideon/):
#   bash ../ferramentas/gideon.sh pedidos                         pega os pedidos pendentes (usado pela ponte)
#   bash ../ferramentas/gideon.sh responder <id> <arquivo.json>   envia a resposta de um pedido
#   bash ../ferramentas/gideon.sh erro <id> "<motivo>"            avisa que não deu para responder
#
# Usa o mesmo ../esteira.env da Esteira (ESTEIRA_URL e ESTEIRA_AGENT_SECRET). Nunca imprime o segredo.
set -u
BASE="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$BASE/esteira.env"
[ -f "$ENV_FILE" ] || { echo "gideon: $ENV_FILE não existe"; exit 1; }
URL="$(grep -m1 '^ESTEIRA_URL=' "$ENV_FILE" | cut -d= -f2-)"
SEGREDO="$(grep -m1 '^ESTEIRA_AGENT_SECRET=' "$ENV_FILE" | cut -d= -f2-)"
[ -n "$URL" ] && [ -n "$SEGREDO" ] || { echo "gideon: esteira.env incompleto"; exit 1; }

ACAO="${1:-}"; ID="${2:-}"; ARG="${3:-}"
case "$ACAO" in
  pedidos)
    ROTA="pedidos"; CORPO='{}' ;;
  responder)
    [ -n "$ID" ] && [ -f "$ARG" ] || { echo "uso: gideon.sh responder <id> <arquivo.json>" >&2; exit 2; }
    ROTA="responder"
    CORPO="$(python3 -c 'import json,sys; d=json.load(open(sys.argv[2])); d["id"]=sys.argv[1]; print(json.dumps(d, ensure_ascii=False))' "$ID" "$ARG")" \
      || { echo "gideon: $ARG não é um JSON válido; corrija e envie de novo"; exit 1; } ;;
  erro)
    [ -n "$ID" ] && [ -n "$ARG" ] || { echo "uso: gideon.sh erro <id> \"<motivo>\"" >&2; exit 2; }
    ROTA="responder"
    CORPO="$(python3 -c 'import json,sys; print(json.dumps({"id": sys.argv[1], "erro": sys.argv[2]}, ensure_ascii=False))' "$ID" "$ARG")" ;;
  *) echo "uso: gideon.sh pedidos | responder <id> <arquivo.json> | erro <id> \"<motivo>\"" >&2; exit 2 ;;
esac

HDR="$(mktemp)"; trap 'rm -f "$HDR"' EXIT; chmod 600 "$HDR"
printf 'Authorization: Bearer %s\nContent-Type: application/json\n' "$SEGREDO" > "$HDR"
RESP="$(curl -sS --max-time 20 -w '\n%{http_code}' -X POST -H @"$HDR" --data-binary "$CORPO" "$URL/api/gideon/agente/$ROTA" 2>&1)"
CODIGO="$(printf '%s' "$RESP" | tail -n1)"; SAIDA="$(printf '%s' "$RESP" | sed '$d')"
case "$CODIGO" in
  2??) printf '%s\n' "$SAIDA"; exit 0 ;;
  400) echo "gideon: resposta recusada, corrija e envie de novo: $SAIDA"; exit 1 ;;
  409) echo "gideon: este pedido já foi respondido"; exit 0 ;;
  *)   echo "gideon: plataforma indisponível (HTTP $CODIGO)"; exit 1 ;;
esac
