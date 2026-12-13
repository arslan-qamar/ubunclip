# Ubunclip

[![CI](https://github.com/arslan-qamar/ubunclip/actions/workflows/ci.yml/badge.svg)](https://github.com/arslan-qamar/ubunclip/actions/workflows/ci.yml)

Ubunclip is a native GNOME Shell clipboard history extension for GNOME Shell 50 (Ubuntu 26.04). It reads the clipboard through Mutter inside the Wayland session. It needs no daemon, external clipboard tool, or network access, and has no third-party runtime dependencies.

## Install from a release

Download `ubunclip@arslan.shell-extension.zip` from the [GitHub Release](https://github.com/arslan-qamar/ubunclip/releases), verify it against the `.sha256` file (`sha256sum -c ubunclip@arslan.shell-extension.zip.sha256`), then run:

```sh
gnome-extensions install --force ubunclip@arslan.shell-extension.zip
gnome-extensions enable ubunclip@arslan
```

Log out and back in so GNOME Shell discovers the extension if it does not appear immediately. To uninstall later: `gnome-extensions uninstall ubunclip@arslan`.

## Install from source

Run these commands from the repository root (requires the GNOME tools: `sudo apt install gnome-shell`):

```sh
make install
```

This builds the extension ZIP into `dist/` and installs it into your user session. `make uninstall` disables and removes it; `scripts/uninstall.sh --purge` also removes any saved history and settings.

The ZIP created by `gnome-extensions pack` can be attached to a GitHub release or submitted for review on GNOME Extensions. Publication to extensions.gnome.org is currently manual — see [docs/ci-cd.md](docs/ci-cd.md).

## Use

- Click the top-bar clipboard icon or press **Ctrl+Alt+V**. Type to search the full text of each entry. Use **↑ / ↓** to move through results, **Enter** to paste, or **Esc** to close. Clicking a result also pastes.
- Selecting a result puts its original text on the clipboard and sends **Ctrl+V** to the application window that was focused before the menu opened, if it is still focused. For applications with a different paste shortcut, use the application's own shortcut after selecting the entry.
- **Pause monitoring** stops recording new copies. **Clear history** removes the recorded entries, including the saved file if present. It leaves the current system clipboard available for ordinary pasting.
- In **Preferences**, set the retention window, keep between 50 and 100 entries, change the shortcut, or enable local persistence. The defaults are 75 entries and a 60-minute lifetime. Copying the same text again moves it to the top and renews its lifetime.

## What is recorded

Ubunclip records plain-text clipboard offers up to 32 KiB. It skips known password-manager formats and recognizable private keys, JWTs, API tokens, labelled credentials, and some generated passwords. This is best-effort filtering. Some secrets look like ordinary text and some ordinary text resembles a secret. Pause monitoring before copying sensitive material.

History stays in memory by default. Opt-in persistence stores unencrypted JSON in `${XDG_STATE_HOME:-$HOME/.local/state}/ubunclip@arslan/history.json`, in a file created with mode `0600`. Turning persistence off removes the saved file. Entries expire by time since capture and expired saved entries are discarded at startup.

## Development

Prerequisites: Node ≥ 20 (development tooling only), Python 3, and `sudo apt install gnome-shell gjs libglib2.0-bin`.

| Command | Purpose |
| --- | --- |
| `make lint` | ESLint over the extension sources and tests |
| `make test` | Unit tests (Node) plus a GJS smoke test |
| `make validate` | Metadata, structure, GSettings schema and supported-version checks |
| `make build` | Build `dist/ubunclip@arslan.shell-extension.zip` and its SHA-256 checksum |
| `make install` | Build and install into the current user session |
| `make uninstall` | Disable and remove the extension |
| `make clean` | Remove build artifacts |

The same `make` targets run in CI: every pull request is linted, validated, tested and audited, and the extension package is built as a workflow artifact. Pushing a `vX.Y.Z` tag that matches `version-name` in `metadata.json` publishes a GitHub Release with the ZIP, checksums and a build-provenance attestation. Details, design decisions and limitations: [docs/ci-cd.md](docs/ci-cd.md).

Tests that need a live GNOME session (installation, clipboard behaviour in real applications, keyboard shortcuts, paste-back) are manual — see the [manual testing checklist](docs/manual-testing.md). They are not run by CI, which has no GNOME session.

Supported GNOME Shell versions are declared in `metadata.json`. Currently that is GNOME 50 only: additional versions are added only after the manual compatibility checklist passes on them.

## License

MIT — see [LICENSE](LICENSE). Security reports: see [SECURITY.md](SECURITY.md).
