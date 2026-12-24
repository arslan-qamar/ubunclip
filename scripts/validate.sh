#!/usr/bin/env bash
# Validate extension metadata, directory structure, GSettings schema,
# imports and (when a tag is given) release-tag consistency.
#
# Usage: scripts/validate.sh [vX.Y.Z]
#   With no argument, release-tag checks are skipped.
#   With a tag, it must match metadata.json "version-name" and have a
#   matching CHANGELOG.md section.
#
# This script never prints clipboard contents; it only deals with
# source files and metadata.
set -euo pipefail

cd "$(dirname "$0")/.."
TAG="${1:-}"

# GNOME Shell versions declared as supported. A version may only be
# added here (and in metadata.json) after the manual compatibility
# checklist in docs/manual-testing.md has been run on that version.
SUPPORTED_GNOME_VERSIONS=("50")

fail() {
    echo "validate: FAIL: $*" >&2
    exit 1
}

command -v node >/dev/null 2>&1 || fail "node is required (>= 20). See docs/ci-cd.md."
command -v glib-compile-schemas >/dev/null 2>&1 || \
    fail "glib-compile-schemas not found. Install with: sudo apt install libglib2.0-bin"

# --- Required files / structure -------------------------------------------------
for f in extension.js prefs.js history.js metadata.json stylesheet.css \
         README.md CHANGELOG.md LICENSE SECURITY.md Makefile package.json \
         eslint.config.js \
         .github/workflows/ci.yml .github/workflows/release.yml \
         .github/dependabot.yml \
         scripts/build.sh scripts/build-deb.sh scripts/install.sh scripts/uninstall.sh scripts/validate.sh \
         tests/history.test.js tests/gjs-smoke.js; do
    [ -f "$f" ] || fail "missing required file: $f"
done
for f in scripts/build.sh scripts/build-deb.sh scripts/install.sh scripts/uninstall.sh scripts/validate.sh; do
    [ -x "$f" ] || fail "script is not executable: $f (chmod +x $f)"
done

# --- Metadata -------------------------------------------------------------------
# Parsed with Node (guaranteed present for development tooling) so the
# checks work identically locally and in CI.
eval "$(node <<'EOF'
const fs = require('fs');
const meta = JSON.parse(fs.readFileSync('metadata.json', 'utf8'));
const shown = (v) => (v === undefined ? '' : String(v));
// Single-quote for POSIX shell so values from metadata.json are data, never code.
const sh = (v) => "'" + String(v).replace(/'/g, "'\\''") + "'";
console.log('UUID=' + sh(shown(meta.uuid)));
console.log('NAME=' + sh(shown(meta.name)));
console.log('DESCRIPTION=' + sh(shown(meta.description)));
console.log('SETTINGS_SCHEMA=' + sh(shown(meta['settings-schema'])));
console.log('VERSION_NAME=' + sh(shown(meta['version-name'])));
console.log('VERSION_INT=' + sh(shown(meta.version)));
console.log('SHELL_VERSIONS=' + sh((meta['shell-version'] ?? []).join(' ')));
EOF
)" 2>/dev/null || fail "metadata.json is not valid JSON"

[ -n "$UUID" ] || fail "metadata.json: missing or empty 'uuid'"
case "$UUID" in
    *@*) : ;;
    *) fail "metadata.json: uuid '$UUID' does not look like an extension uuid (expected name@domain)" ;;
esac
[ -n "$NAME" ] || fail "metadata.json: missing 'name'"
[ -n "$DESCRIPTION" ] || fail "metadata.json: missing 'description'"
[ -n "$SETTINGS_SCHEMA" ] || fail "metadata.json: missing 'settings-schema'"
case "$VERSION_INT" in
    ''|*[!0-9]*) fail "metadata.json: 'version' must be a positive integer (got '$VERSION_INT')" ;;
esac
[ "$VERSION_INT" -ge 1 ] || fail "metadata.json: 'version' must be >= 1"

SEMVER_RE='^[0-9]+\.[0-9]+\.[0-9]+$'
[[ "$VERSION_NAME" =~ $SEMVER_RE ]] || \
    fail "metadata.json: 'version-name' must be a semantic version X.Y.Z (got '$VERSION_NAME')"

# Every declared shell version must be in the supported list, and every
# supported version must be declared (no silent drift in either direction).
declared=" $SHELL_VERSIONS "
for v in $SHELL_VERSIONS; do
    [[ "$v" =~ ^[0-9]+$ ]] || fail "metadata.json: shell-version '$v' is not a numeric GNOME version"
    supported="no"
    for s in "${SUPPORTED_GNOME_VERSIONS[@]}"; do
        [ "$v" = "$s" ] && supported="yes"
    done
    [ "$supported" = "yes" ] || fail "metadata.json declares GNOME $v, which is not in SUPPORTED_GNOME_VERSIONS in scripts/validate.sh. Only declare a version after running docs/manual-testing.md on it."
done
for s in "${SUPPORTED_GNOME_VERSIONS[@]}"; do
    case "$declared" in
        *" $s "*) : ;;
        *) fail "GNOME $s is listed as supported in scripts/validate.sh but missing from metadata.json 'shell-version'" ;;
    esac
done

# --- GSettings schema -----------------------------------------------------------
SCHEMA_FILE="schemas/${SETTINGS_SCHEMA}.gschema.xml"
[ -f "$SCHEMA_FILE" ] || fail "GSettings schema not found: $SCHEMA_FILE"
grep -q "id=\"${SETTINGS_SCHEMA}\"" "$SCHEMA_FILE" || \
    fail "$SCHEMA_FILE does not declare schema id '$SETTINGS_SCHEMA' (must match metadata.json 'settings-schema')"

glib-compile-schemas --strict --dry-run schemas/ || fail "GSettings schema failed 'glib-compile-schemas --strict'"

# Every schema key must be referenced in code, and code must not use keys
# that are absent from the schema.
while IFS= read -r key; do
    [ -n "$key" ] || continue
    grep -Fq "'$key'" extension.js prefs.js history.js || \
        fail "schema key '$key' is defined in $SCHEMA_FILE but never used in extension.js/prefs.js"
done < <(sed -n 's/.*<key name="\([^"]*\)".*/\1/p' "$SCHEMA_FILE")

used_keys="$(grep -h -oE "(get|set)_(boolean|int|strv)\('[^']+'|bind\('[^']+'|addKeybinding\('[^']+'" extension.js prefs.js | sed -E "s/.*\('([^']+)'/\1/" | sort -u)"
for key in $used_keys; do
    grep -q "<key name=\"$key\"" "$SCHEMA_FILE" || \
        fail "code uses settings key '$key' which is not defined in $SCHEMA_FILE"
done

# --- JavaScript syntax + imports -------------------------------------------------
for f in extension.js prefs.js history.js; do
    node --check "$f" >/dev/null 2>&1 || fail "$f has a JavaScript syntax error (node --check)"
done

# The extension must not gain runtime dependencies: only GJS/GNOME Shell
# imports, resource:// imports and relative imports are allowed.
while IFS= read -r line; do
    case "$line" in
        *"from 'gi://"*|*"from \"gi://"*|\
        *"from 'resource:///org/gnome/shell/"*|*"from 'resource:///org/gnome/Shell/Extensions/"*|\
        *"from './"*|*"from \"./"*)
            : ;;
        *)
            fail "disallowed import (only gi://, GNOME Shell resource:// and relative ./ imports are permitted): $line" ;;
    esac
done < <(grep -h "^import" extension.js prefs.js history.js)

# --- No runtime npm dependencies -------------------------------------------------
if node -e "const p=require('./package.json'); process.exit(p.dependencies && Object.keys(p.dependencies).length ? 1 : 0)"; then
    : # no runtime dependencies, as required
else
    fail "package.json declares runtime 'dependencies'; the extension must have zero third-party runtime dependencies (development-only dependencies belong in 'devDependencies')"
fi

# --- Accidental credential literals in shipped sources ---------------------------
# tests/ is excluded: it uses clearly synthetic, dynamically built strings.
# History.js pattern definitions intentionally contain fragments such as
# 'gh[pousr]_', which do not match these literal shapes.
if grep -nE 'ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{10,}|-----BEGIN [A-Z][A-Z0-9 ]*PRIVATE KEY-----|AKIA[A-Z0-9]{16}' \
        extension.js prefs.js history.js scripts/*.sh >/dev/null 2>&1; then
    fail "a string resembling a credential literal was found in shipped sources (synthetic test values belong in tests/)"
fi

# --- Release tag consistency (only when a tag is supplied) -----------------------
if [ -n "$TAG" ]; then
    [[ "$TAG" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]] || \
        fail "release tag '$TAG' does not match the required vX.Y.Z semantic-version format"
    tag_version="${TAG#v}"
    [ "$tag_version" = "$VERSION_NAME" ] || \
        fail "release tag '$TAG' does not match metadata.json 'version-name' ($VERSION_NAME); bump version-name (and CHANGELOG.md) before tagging"
    grep -qE "^## \[$tag_version\]" CHANGELOG.md || \
        fail "CHANGELOG.md has no '## [$tag_version]' section for release $TAG"
    echo "validate: tag $TAG is consistent with metadata.json version-name $VERSION_NAME"
fi

echo "validate: OK (uuid=$UUID, GNOME: $SHELL_VERSIONS, version-name=$VERSION_NAME)"
