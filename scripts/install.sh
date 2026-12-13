#!/usr/bin/env bash
# Install Ubunclip into the current user's GNOME Shell session.
#
# Usage: scripts/install.sh [path/to/ubunclip@arslan.shell-extension.zip]
#   With no argument, the extension is built from the current sources
#   first. With a ZIP argument (e.g. downloaded from a GitHub Release),
#   that file is installed as-is.
#
# On Wayland, GNOME Shell only discovers newly installed extensions
# after a restart of the shell (log out and back in).
set -euo pipefail

cd "$(dirname "$0")/.."

command -v gnome-extensions >/dev/null 2>&1 || {
    echo "install: gnome-extensions not found. Install with: sudo apt install gnome-shell" >&2
    exit 1
}

UUID="$(sed -n 's/.*"uuid"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' metadata.json | head -n 1)"
[ -n "$UUID" ] || { echo "install: could not read uuid from metadata.json" >&2; exit 1; }

if [ "$#" -gt 0 ]; then
    ZIP="$1"
    [ -f "$ZIP" ] || { echo "install: no such file: $ZIP" >&2; exit 1; }
else
    ./scripts/build.sh
    ZIP="dist/${UUID}.shell-extension.zip"
fi

gnome-extensions install --force "$ZIP"

if gnome-extensions enable "$UUID" 2>/dev/null; then
    echo "install: $UUID installed and enabled."
else
    echo "install: $UUID installed."
    echo "install: enabling did not succeed yet. Log out and back in, then run:"
    echo "install:   gnome-extensions enable $UUID"
fi
echo "install: open preferences with: gnome-extensions prefs $UUID"
echo "install: keyboard shortcut defaults to Ctrl+Alt+V."
