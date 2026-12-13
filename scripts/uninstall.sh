#!/usr/bin/env bash
# Disable and uninstall Ubunclip from the current user's session.
#
# Usage: scripts/uninstall.sh [--purge]
#   --purge also removes the locally saved clipboard history file
#   (${XDG_STATE_HOME:-~/.local/state}/<uuid>/). Without --purge the
#   saved history (if persistence was enabled) is left in place.
set -euo pipefail

cd "$(dirname "$0")/.."

command -v gnome-extensions >/dev/null 2>&1 || {
    echo "uninstall: gnome-extensions not found. Install with: sudo apt install gnome-shell" >&2
    exit 1
}

UUID="$(sed -n 's/.*"uuid"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' metadata.json | head -n 1)"
[ -n "$UUID" ] || { echo "uninstall: could not read uuid from metadata.json" >&2; exit 1; }

gnome-extensions disable "$UUID" 2>/dev/null || \
    echo "uninstall: $UUID was not enabled (nothing to disable)."
if gnome-extensions uninstall "$UUID" 2>/dev/null; then
    echo "uninstall: $UUID uninstalled."
else
    echo "uninstall: GNOME Shell does not report $UUID as installed."
fi
# Fallback: a just-installed extension that GNOME Shell has not picked
# up yet is invisible to `gnome-extensions uninstall`. Remove its
# directory directly so uninstall always leaves nothing behind.
EXT_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/gnome-shell/extensions/$UUID"
if [ -d "$EXT_DIR" ]; then
    rm -rf "$EXT_DIR"
    echo "uninstall: removed leftover extension directory $EXT_DIR"
fi

if [ "${1:-}" = "--purge" ]; then
    STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/$UUID"
    rm -rf "$STATE_DIR"
    echo "uninstall: removed saved history directory $STATE_DIR"
    if command -v dconf >/dev/null 2>&1; then
        dconf reset -f "/org/gnome/shell/extensions/ubunclip/" && \
            echo "uninstall: reset settings under /org/gnome/shell/extensions/ubunclip/"
    fi
else
    echo "uninstall: $UUID removed. Saved history (if any) remains under:"
    echo "uninstall:   ${XDG_STATE_HOME:-$HOME/.local/state}/$UUID"
    echo "uninstall: re-run with --purge to remove it and reset the settings."
fi
