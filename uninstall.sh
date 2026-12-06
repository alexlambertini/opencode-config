#!/usr/bin/env bash
# Restaura o backup mais recente da configuracao do opencode (feito pelo install.sh).
set -euo pipefail
CFG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
LAST="$(ls -d "$CFG_DIR".bak-* 2>/dev/null | sort | tail -1 || true)"
[ -n "$LAST" ] || { echo "Nenhum backup encontrado ($CFG_DIR.bak-*)."; exit 1; }
echo "Restaurando $LAST -> $CFG_DIR"
mv "$CFG_DIR" "$CFG_DIR.removido-$(date +%Y%m%d-%H%M%S)"
cp -a "$LAST" "$CFG_DIR"
echo "Feito. A configuracao instalada ficou em $CFG_DIR.removido-*"
