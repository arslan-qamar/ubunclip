#!/usr/bin/env bash
# Package the built extension for system-wide installation on Ubuntu 26.04.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v dpkg-deb >/dev/null || { echo "build-deb: dpkg-deb is required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "build-deb: python3 is required" >&2; exit 1; }
command -v glib-compile-schemas >/dev/null || { echo "build-deb: glib-compile-schemas is required" >&2; exit 1; }

VERSION="$(python3 -c 'import json; print(json.load(open("metadata.json"))["version-name"])')"
UUID="$(python3 -c 'import json; print(json.load(open("metadata.json"))["uuid"])')"
ZIP="dist/${UUID}.shell-extension.zip"
[ -f "$ZIP" ] || { echo "build-deb: run make build first" >&2; exit 1; }

PACKAGE="ubunclip_${VERSION}_all.deb"
STAGING="$(mktemp -d)"
trap 'rm -rf "$STAGING"' EXIT
EXT_DIR="$STAGING/usr/share/gnome-shell/extensions/$UUID"
mkdir -p "$EXT_DIR" "$STAGING/DEBIAN"
chmod 755 "$STAGING"
python3 - "$ZIP" "$EXT_DIR" <<'PY'
import sys
import zipfile

with zipfile.ZipFile(sys.argv[1]) as archive:
    archive.extractall(sys.argv[2])
PY
glib-compile-schemas --strict "$EXT_DIR/schemas"
find "$STAGING/usr" -type d -exec chmod 755 {} +
find "$STAGING/usr" -type f -exec chmod 644 {} +
cat > "$STAGING/DEBIAN/control" <<EOF
Package: ubunclip
Version: $VERSION
Section: gnome
Priority: optional
Architecture: all
Depends: gnome-shell (>= 50), gnome-shell (<< 51)
Maintainer: Ubunclip contributors <noreply@github.com>
Description: Clipboard history extension for GNOME Shell 50
 Search and paste recent text from the GNOME clipboard.
EOF
dpkg-deb --root-owner-group --build "$STAGING" "dist/$PACKAGE"
(cd dist && sha256sum "$PACKAGE" > "$PACKAGE.sha256")
(cd dist && sha256sum -c "$PACKAGE.sha256" >/dev/null)
echo "build-deb: created dist/$PACKAGE and its checksum"
