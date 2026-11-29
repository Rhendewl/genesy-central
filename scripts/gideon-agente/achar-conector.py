#!/usr/bin/env python3
"""Acha a configuração do conector Genesy que o Alfred (ou o Bruce) já usa e grava
uma cópia para a sessão do Gideon, com o cabeçalho X-Genesy-Agente: gideon.
O segredo nunca é impresso. Uso: achar-conector.py <pasta base dos agentes> <destino .mcp.json>"""
import glob, json, os, sys

base, destino = sys.argv[1], sys.argv[2]

def candidatos():
    for agente in ("alfred", "bruce"):
        yield os.path.join(base, agente, ".mcp.json")
    yield from sorted(glob.glob(os.path.join(base, "*", ".mcp.json")))
    for f in ("~/.claude.json", "~/.mcp.json", "~/.claude/settings.json", "~/.claude/mcp.json"):
        yield os.path.expanduser(f)

def servidores(obj, onde):
    """Percorre o JSON atrás de servidores MCP http que apontam para /api/mcp da Genesy."""
    if isinstance(obj, dict):
        url = obj.get("url")
        if isinstance(url, str) and "/api/mcp" in url and "gideon" not in onde:
            yield obj
        for k, v in obj.items():
            yield from servidores(v, onde + "/" + str(k))
    elif isinstance(obj, list):
        for v in obj:
            yield from servidores(v, onde)

achado = None
for caminho in candidatos():
    if not os.path.isfile(caminho):
        continue
    try:
        with open(caminho) as f:
            dados = json.load(f)
    except Exception:
        continue
    for s in servidores(dados, caminho):
        achado = (caminho, s)
        break
    if achado:
        break

if not achado:
    print("Não achei a configuração do conector Genesy do Alfred. Rode de novo com GENESY_MCP_SECRET=... no ambiente.")
    sys.exit(1)

origem, s = achado
headers = {k: v for k, v in (s.get("headers") or {}).items() if isinstance(v, str)}
headers["X-Genesy-Agente"] = "gideon"
cfg = {"mcpServers": {"genesy": {"type": "http", "url": s["url"], "headers": headers}}}
with open(destino, "w") as f:
    json.dump(cfg, f, indent=2)
os.chmod(destino, 0o600)
print(f"Conector copiado da configuração em {origem} (segredo não exibido).")
