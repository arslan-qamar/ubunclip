#!/usr/bin/env bash
# Build the distributable extension ZIP into dist/ and write a SHA-256
# checksum sidecar next to it. The ZIP contents are checked against an
# allowlist so development files (package.json, tests/, workflows, ...)
# can never leak into a release package.
set -euo pipefail

cd "$(dirname "$0")/.."

command -v gnome-extensions >/dev/null 2>&1 || {
    echo "build: gnome-extensions not found. Install with: sudo apt install gnome-shell" >&2
    exit 1
}
command -v python3 >/dev/null 2>&1 || {
    echo "build: python3 not found (used only to inspect the ZIP contents)." >&2
    exit 1
}

UUID="$(sed -n 's/.*"uuid"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' metadata.json | head -n 1)"
[ -n "$UUID" ] || { echo "build: could not read uuid from metadata.json" >&2; exit 1; }

ZIP_NAME="${UUID}.shell-extension.zip"
mkdir -p dist
rm -f "dist/${ZIP_NAME}" "dist/${ZIP_NAME}.sha256"

# history.js is imported by extension.js but is not a file
# gnome-extensions pack includes by default, so it is passed explicitly.
gnome-extensions pack --force --extra-source=history.js --out-dir=dist .
[ -f "dist/${ZIP_NAME}" ] || { echo "build: expected package dist/${ZIP_NAME} was not created" >&2; exit 1; }

# --- Verify ZIP contents against an allowlist -------------------------------------
python3 - "$ZIP_NAME" <<'PYEOF'
import re
import sys
import zipfile

zip_path = sys.argv[1]
allowed = re.compile(
    r"^("
    r"extension\.js|prefs\.js|history\.js|metadata\.json|stylesheet\.css|"
    r"schemas/[^/]+|"
    r"icons?/.*|locale/.*"
    r")$"
)
with zipfile.ZipFile(f"dist/{zip_path}") as zf:
    names = zf.namelist()
bad = [n for n in names if n and not n.endswith("/") and not allowed.match(n)]
if bad:
    print("build: ZIP contains non-extension files:", file=sys.stderr)
    for name in bad:
        print(f"  {name}", file=sys.stderr)
    sys.exit(1)
for required in ("extension.js", "prefs.js", "history.js", "metadata.json"):
    if required not in names:
        print(f"build: ZIP is missing required file: {required}", file=sys.stderr)
        sys.exit(1)
PYEOF

# --- Checksum ----------------------------------------------------------------------
(cd dist && sha256sum "${ZIP_NAME}" > "${ZIP_NAME}.sha256")
(cd dist && sha256sum -c "${ZIP_NAME}.sha256" >/dev/null)

echo "build: created dist/${ZIP_NAME}"
echo "build: created dist/${ZIP_NAME}.sha256"
