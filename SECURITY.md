# Security policy

## Reporting a vulnerability

Please report vulnerabilities privately through
[GitHub Private Vulnerability Reporting](https://github.com/arslan-qamar/ubunclip/security/advisories/new)
rather than opening a public issue. Include the GNOME Shell version,
how Ubunclip was installed (release ZIP, source build, or GNOME
Extensions), and reproduction steps.

**Never include real clipboard contents, saved history files, or real
credentials in a report.** Synthetic examples that reproduce the same
shape are sufficient.

## Supported versions

Only the latest release, running on a GNOME Shell version declared in
`metadata.json` (currently GNOME 50), receives security fixes.

## Data handling

- Ubunclip reads the local Wayland clipboard through Mutter inside the
  GNOME Shell process. It uses no network access, no daemon, no
  telemetry and no third-party runtime dependencies.
- History is kept in memory only by default. Opt-in persistence
  (`persist-history`) stores unencrypted JSON in a file created with
  mode `0600` under
  `${XDG_STATE_HOME:-$HOME/.local/state}/ubunclip@arslan/history.json`.
- Credential filtering is best-effort pattern matching, not a security
  boundary. Clipboard offers from known password managers are skipped,
  and recognisable secrets (private keys, tokens, labelled credentials)
  are rejected, but some secrets look like ordinary text. Pause
  monitoring before copying sensitive material.
- CI and release workflows never receive credentials: publication uses
  the short-lived automatic `GITHUB_TOKEN` with least-privilege,
  per-job permissions, and third-party actions are pinned to immutable
  commit SHAs. Clipboard contents are never logged or uploaded as
  artifacts; tests use synthetic credential-shaped strings only.
