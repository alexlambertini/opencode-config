#!/usr/bin/env bash
# Instalador: opencode + configuracao (agentes, skills, comandos, memory.md)
# Uso:  curl -fsSL https://raw.githubusercontent.com/alexlambertini/opencode-config/main/install.sh | bash
# Opcoes: --no-opencode (so config) | --yes (sem perguntas) | --dry-run | --ref <branch/tag>
set -euo pipefail

REPO="alexlambertini/opencode-config"
REF="main"
CFG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
INSTALL_OPENCODE=1; ASSUME_YES=0; DRY=0

while [ $# -gt 0 ]; do
  case "$1" in
    --no-opencode) INSTALL_OPENCODE=0 ;;
    --yes|-y) ASSUME_YES=1 ;;
    --dry-run) DRY=1 ;;
    --ref) REF="${2:?faltou o valor de --ref}"; shift ;;
    -h|--help) sed -n '2,5p' "$0"; exit 0 ;;
    *) echo "Opcao desconhecida: $1" >&2; exit 2 ;;
  esac
  shift
done

say()  { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!!\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31mERRO:\033[0m %s\n' "$*" >&2; exit 1; }
run()  { if [ "$DRY" = 1 ]; then echo "[dry-run] $*"; else "$@"; fi; }
need() { command -v "$1" >/dev/null 2>&1 || die "Preciso do '$1' instalado."; }

need curl; need tar

# 1) opencode
if [ "$INSTALL_OPENCODE" = 1 ]; then
  if command -v opencode >/dev/null 2>&1; then
    say "opencode ja instalado: $(opencode --version 2>/dev/null || echo '?')"
  else
    say "Instalando opencode (instalador oficial)..."
    if [ "$DRY" = 1 ]; then echo "[dry-run] curl -fsSL https://opencode.ai/install | bash"
    else curl -fsSL https://opencode.ai/install | bash; fi
  fi
fi

# 2) origem dos arquivos: pasta local (git clone) ou download do GitHub
SRC=""
SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || true)"
if [ -n "$SELF_DIR" ] && [ -d "$SELF_DIR/config" ]; then
  SRC="$SELF_DIR/config"
else
  TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
  say "Baixando configuracao ($REPO@$REF)..."
  curl -fsSL "https://codeload.github.com/$REPO/tar.gz/$REF" | tar -xz -C "$TMP" --strip-components=1
  SRC="$TMP/config"
fi
[ -f "$SRC/opencode.json" ] || die "Origem invalida: $SRC"

# 3) backup do que existe
if [ -d "$CFG_DIR" ] && [ -n "$(ls -A "$CFG_DIR" 2>/dev/null)" ]; then
  BK="$CFG_DIR.bak-$(date +%Y%m%d-%H%M%S)"
  say "Configuracao existente encontrada. Backup em: $BK"
  if [ "$ASSUME_YES" = 0 ] && [ -t 0 ]; then
    read -r -p "Continuar e sobrescrever os arquivos do pacote (seu backup fica salvo)? [s/N] " a
    case "$a" in s|S|y|Y) ;; *) die "Cancelado." ;; esac
  fi
  run cp -a "$CFG_DIR" "$BK"
fi

# 4) copia (nao apaga nada seu: so sobrescreve os arquivos do pacote)
say "Instalando em $CFG_DIR"
run mkdir -p "$CFG_DIR"
run cp -a "$SRC"/. "$CFG_DIR"/
run chmod 600 "$CFG_DIR/opencode.json"
if [ "$DRY" = 0 ] && [ "$CFG_DIR" != "$HOME/.config/opencode" ]; then
  sed -i.tmp "s#~/.config/opencode/#$CFG_DIR/#g" "$CFG_DIR/opencode.json" && rm -f "$CFG_DIR/opencode.json.tmp"
fi

# 4b) painel local (opcional, precisa de Node >= 18) + comando opencode-panel
if [ -d "$SRC/../panel" ]; then
  run mkdir -p "$CFG_DIR/panel/defaults"
  run cp -a "$SRC/../panel/." "$CFG_DIR/panel/"
  run cp -a "$SRC/postura-critica.md" "$CFG_DIR/panel/defaults/postura-critica.md"
  BIN="$HOME/.local/bin"; run mkdir -p "$BIN"
  if [ "$DRY" = 0 ]; then
    printf '#!/usr/bin/env bash\nexec node "%s/panel/server.js" --config "%s" "$@"\n' "$CFG_DIR" "$CFG_DIR" > "$BIN/opencode-panel"; chmod +x "$BIN/opencode-panel"
  fi
  command -v node >/dev/null 2>&1 || warn "Node.js nao encontrado: instale o Node >= 18 para usar o painel (opencode-panel)."
  case ":$PATH:" in *":$BIN:"*) ;; *) warn "Adicione $BIN ao PATH para usar o comando opencode-panel." ;; esac
fi

# 5) verificacao
if [ "$DRY" = 0 ] && command -v opencode >/dev/null 2>&1; then
  say "Agentes carregados:"
  (cd "$HOME" && timeout 20 opencode debug agents 2>/dev/null) | grep -E '^    "id"' | sed 's/.*"id": //; s/[",]//g; s/^/   - /' || true
fi

cat <<MSG

Pronto! Proximos passos:
  1. cd seu-projeto && opencode
  2. Rode /mem-init para criar o memory.md do projeto
  3. Painel de configuracao: opencode-panel  (abre em http://localhost:4000)
  4. Modelo padrao: opencode/big-pickle (gratuito). Para outros: /models  ou  opencode auth login
Manual completo: https://github.com/$REPO#readme
MSG
