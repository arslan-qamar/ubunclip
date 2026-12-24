# CI/CD architecture and decisions

This document records how Ubunclip is built, tested and released, and
the limitations of that automation. It is the policy companion to
`.github/workflows/ci.yml` and `.github/workflows/release.yml`.

## Layout

The extension keeps its original flat layout: `extension.js`,
`prefs.js`, `history.js`, `metadata.json`, `stylesheet.css` and
`schemas/` live at the repository root, which is how
`gnome-extensions pack` expects to find them. Tooling was added
*around* that layout instead of restructuring the extension:

```text
.github/workflows/   ci.yml, release.yml
.github/dependabot.yml
scripts/             build.sh, install.sh, uninstall.sh, validate.sh
tests/               history.test.js (Node), gjs-smoke.js (GJS)
docs/                this file, manual-testing.md
Makefile  package.json (+package-lock.json)  eslint.config.js
```

`gnome-extensions pack` only bundles the extension files (plus
`history.js` via `--extra-source`), and `scripts/build.sh` verifies
the resulting ZIP against an allowlist, so development files
(`package.json`, `node_modules/`, `tests/`, workflows) can never leak
into a release package.

## One entry point: `make`

CI and local development run exactly the same commands; workflows
contain no build logic of their own.

| Command | What it does |
| --- | --- |
| `make lint` | ESLint over extension, tests and config (bootstraps `npm ci` on first run) |
| `make test` | Node unit tests for `history.js`, then the GJS smoke test if `gjs` is present (warns and says "skipped" — never "passed" — if it is not) |
| `make validate` | Structure, metadata, schema (`glib-compile-schemas --strict`), settings-key cross-checks, import allowlist, no-runtime-dependencies; with `TAG=vX.Y.Z` also release-tag consistency |
| `make build` | `gnome-extensions pack` into `dist/`, ZIP allowlist check, SHA-256 sidecar |
| `make build-deb` | Build the ZIP and a system-wide Ubuntu package with a compiled schema and SHA-256 sidecar |
| `make install` / `make uninstall` | Install/uninstall in the current user session (`--purge` for `scripts/uninstall.sh` also removes saved history and settings) |
| `make clean` | Removes `dist/`, stray ZIPs and the compiled schema |

Prerequisites: bash, Node ≥ 20 (tooling only), Python 3 (ZIP
inspection in `build.sh`), and the GNOME tools (`gnome-shell` for
`gnome-extensions`, `gjs`, `libglib2.0-bin` for
`glib-compile-schemas`). On Ubuntu:
`sudo apt install gnome-shell gjs libglib2.0-bin python3`.

## CI (`.github/workflows/ci.yml`)

Triggers on pushes to `main` and on pull requests targeting `main`.
Superseded runs are cancelled (`concurrency` + `cancel-in-progress`).
Top-level permissions are `contents: read`; the workflow needs no
secrets.

Jobs (all on GitHub-hosted `ubuntu-24.04`):

1. **validate** — `npm ci`, `make lint`, `make validate`, `make test`.
2. **security** — `npm audit --audit-level=high` over the full
   lockfile, including development dependencies (they execute on
   developer machines even though they never ship).
3. **build** (needs 1+2) — `make build-deb`, ZIP and `.deb` uploaded as a 7-day
   workflow artifact.

`ubuntu-24.04` is used for its *tooling* (Node, GJS, glib,
`gnome-extensions`); it is not the target platform and its GNOME/GJS
versions differ from Ubuntu 26.04 / GNOME 50. That is safe because CI
never claims desktop compatibility — see "Testing" below.

## Release (`.github/workflows/release.yml`)

Triggered only by `vX.Y.Z` tags. Runs are never cancelled. Two jobs,
least privilege each:

1. **build** (`contents: read`, `id-token: write`, `attestations: write`)
   — full lint/validate/test/audit, `make build`, then a GitHub
   build-provenance attestation (`actions/attest-build-provenance`)
   for the ZIP, then the package is handed to the next job as an
   artifact.
2. **publish** (`contents: write` only) — verifies the SHA-256
   checksum, creates (or, on re-run, updates) the GitHub Release with
   GitHub-generated release notes plus an installation section, and
   attaches the ZIP, `.deb` and checksum files. Publication uses the automatic
   `GITHUB_TOKEN`; no long-lived credentials exist anywhere.

Failed validation, tests or audits prevent publication because the
publish job depends on the build job.

### Versioning rule

A release tag `vX.Y.Z` must exactly match `version-name` in
`metadata.json`, and `CHANGELOG.md` must contain a `## [X.Y.Z]`
section; `make validate TAG=vX.Y.Z` (run in the release workflow)
enforces both. To release:

1. Bump `version-name` in `metadata.json` (and `package.json`).
2. Move the `CHANGELOG.md` `[Unreleased]` entries under `## [X.Y.Z]`.
3. Commit, then tag: `git tag vX.Y.Z && git push origin vX.Y.Z`.

`metadata.json`'s integer `version` is a separate counter required by
the GNOME Extensions website; increment it manually per EGO upload.
It is not derived from the tag.

### GNOME Extensions website

Submission to extensions.gnome.org is intentionally **not**
automated yet. When it is added, it should be a separate workflow
gated on a GitHub `environment` with required reviewers (manual
approval), using a short-lived or environment-scoped credential —
never folded into the tag workflow above. Until then, maintainers
upload the release ZIP manually, after running
`docs/manual-testing.md`.

## Testing strategy

Automated (every PR / push):

- **Unit tests** (`tests/history.test.js`, Node's built-in runner, no
  extra dependencies): clipboard history ordering, duplicate
  detection/renewal, sensitive-data filtering with synthetic
  credential-shaped strings, byte-limit handling, retention/trim and
  restore policies.
- **GJS runtime smoke test** (`tests/gjs-smoke.js`): the same
  platform-independent logic executed under the real GJS/SpiderMonkey
  runtime.
- **Validation**: ESLint (also the syntax check for `extension.js` /
  `prefs.js`, which cannot execute outside GNOME Shell), metadata and
  supported-version checks, `glib-compile-schemas --strict`,
  settings-key cross-checks between code and schema, import allowlist
  (no runtime dependencies can creep in), ZIP content allowlist,
  `npm audit`.

Manual (see `docs/manual-testing.md`): everything that needs a live
GNOME session — installation/upgrade/uninstall, clipboard monitoring
across applications, password-manager formats, paste-back, keyboard
shortcuts, Preferences/GSettings behaviour, persistence and expiry.
**Desktop integration tests are not run in CI and are never reported
as passed there**; the runners have no Wayland compositor or GNOME
session, and faking one would produce false confidence. A GNOME
version is declared in `metadata.json` only after the manual
checklist passes on it (currently GNOME 50 on Ubuntu 26.04 only;
48/49 were dropped until tested).

## Security posture

- GitHub-hosted runners only; no self-hosted runners, containers,
  cloud services, telemetry or custom update mechanism.
- Least-privilege, per-job `GITHUB_TOKEN` permissions; no secrets are
  required for CI or releases.
- Every third-party action is pinned to an immutable commit SHA with
  the version kept in a trailing comment; Dependabot
  (`.github/dependabot.yml`) opens weekly PRs for actions and npm
  development dependencies, which CI then validates.
- Enable in repository settings (one-time, manual): Dependabot
  alerts, the dependency graph, secret scanning and push protection.
- Clipboard contents are never printed by scripts/tests or uploaded
  as artifacts; tests use invented, synthetic credential shapes
  (token-shaped literals are built dynamically so no secret-like
  string is committed). `scripts/validate.sh` additionally scans the
  shipped sources for accidental credential literals.
- Zero third-party runtime dependencies: the extension imports only
  `gi://`, GNOME Shell `resource://` modules and `./history.js`
  (enforced by validation). ESLint et al. are development-only and
  excluded from the ZIP (allowlist-verified at build time).

## Limitations

- ESLint parses `extension.js`/`prefs.js` but cannot execute them;
  their runtime behaviour is covered only by the manual checklist.
- The GJS smoke test runs the runner's GJS, not necessarily the exact
  build shipping with Ubuntu 26.04; the pure-logic surface it covers
  is deliberately small and stable.
- Credential filtering in `history.js` is best-effort pattern
  matching, not a guarantee (see `SECURITY.md`).
- Release notes are generated from GitHub's commit/PR history and
  appended with install instructions; they are not a substitute for
  `CHANGELOG.md`, which remains the curated record.
- There is no automated upgrade testing between extension versions;
  the manual checklist covers install → upgrade → uninstall by hand.
