# Changelog

All notable changes to Ubunclip are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and releases follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
The release tag (`vX.Y.Z`) must match `version-name` in `metadata.json`;
the release workflow enforces this and requires a `## [X.Y.Z]` section
before a tag can be published.

## [Unreleased]

## [1.0.1]

### Fixed

- Release packaging and installation instructions.

### Added

- Debian package for system-wide installation on Ubuntu 26.04.

## [1.0.0]

### Added

- Clipboard history panel with search, keyboard navigation and paste-back.
- Preferences for history limit, retention window, keyboard shortcut,
  pause monitoring and opt-in local persistence.
- Best-effort filtering of password-manager clipboard formats and
  recognisable credential-shaped text.
- CI/CD: GitHub Actions validation on every pull request, tagged
  GitHub Releases with checksums and build-provenance attestations,
  Dependabot updates, and local `make` targets mirroring CI.

### Notes

- Initially targets Ubuntu 26.04 / GNOME Shell 50 only. Additional
  GNOME Shell versions are declared only after manual compatibility
  testing (see `docs/manual-testing.md`).
