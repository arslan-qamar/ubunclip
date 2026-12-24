# Manual testing checklist

Some Ubunclip behaviour can only be exercised inside a real GNOME
Shell session on Wayland: clipboard ownership, the panel menu, key
grabbing, paste-back into another window and GSettings integration.
**GitHub Actions does not run these tests and must never be reported
as having passed them.** CI covers the platform-independent logic
(`history.js`) under Node and GJS, linting, metadata/schema
validation and packaging only.

Run this checklist on a real (or VM) Ubuntu/GNOME session before
declaring a new GNOME Shell version in `metadata.json`, and before
each release. Record each run in the table at the bottom; only then
add the version to `shell-version` in `metadata.json` **and** to
`SUPPORTED_GNOME_VERSIONS` in `scripts/validate.sh` (validation fails
if the two disagree).

Do not record real clipboard contents in test notes. Use throwaway
text and the synthetic credential-shaped strings from
`tests/history.test.js`.

## Environment record

For every run, note:

```sh
gnome-shell --version
cat /etc/os-release | head -2   # distribution (e.g. Ubuntu 26.04)
echo "$XDG_SESSION_TYPE"        # expect: wayland
```

## Installation

- [ ] Fresh install from a release ZIP:
      `gnome-extensions install --force ubunclip@arslan.shell-extension.zip`
      succeeds; enable the extension and confirm the clipboard icon appears
      in the top bar. Log out and back in first if GNOME does not list it yet.
- [ ] Fresh install from the Ubuntu `.deb`:
      `sudo apt install ./ubunclip_<version>_all.deb`, then enable the
      extension and confirm preferences load. Log out and back in only if
      GNOME does not list it yet. Remove it with
      `sudo apt remove ubunclip` after testing.
- [ ] Fresh install from source: `make install` succeeds with the same result.
- [ ] `gnome-extensions prefs ubunclip@arslan` opens without errors;
      every control reflects the stored value after reopening.
- [ ] Upgrade: install an older ZIP, use the extension, then
      `make install` (or install a newer ZIP) over it. History
      behaviour is sane, settings are preserved, no duplicate panel icon.
- [ ] Downgrade/rollback: reinstalling the older ZIP restores the
      previous behaviour.
- [ ] Uninstall: `make uninstall` removes the extension and the panel
      icon; the session stays stable. With persistence previously
      enabled, `make uninstall --purge` also removes the saved history
      file and resets settings.

## Clipboard monitoring

- [ ] Copying plain text in several applications (browser, editor,
      terminal) adds entries, newest first.
- [ ] Copying non-text content (image, files) adds no entry and
      produces no error.
- [ ] Copying the same text twice does not duplicate the entry; it
      moves to the top.
- [ ] Pausing monitoring (panel toggle or Preferences) stops new
      entries; resuming records again.
- [ ] Entries expire after the configured retention window and the
      limit is enforced (set a small window/limit in Preferences to
      observe this quickly).
- [ ] Very large clipboard text (> 32 KiB) is not recorded and causes
      no error or hang.
- [ ] Clearing history empties the panel; the current system clipboard
      content remains available for ordinary pasting.

## Sensitive data

Use only synthetic values (see `tests/history.test.js` for shapes):

- [ ] Clipboard offers from a password manager (concealed/private
      clipboard formats) are not recorded.
- [ ] A synthetic labelled credential (e.g. `password=synthetic-...`)
      is not recorded.
- [ ] A synthetic private-key header or token-shaped string is not
      recorded.
- [ ] Ordinary sentences mentioning "password" without a credential
      shape are still recorded.

Filtering is best-effort; note any false positives/negatives, but do
not paste real secrets into notes or issues.

## Panel interaction, search and paste-back

- [ ] Clicking the panel icon opens the menu with the search field
      focused.
- [ ] Typing filters entries by full-text, case-insensitive search.
- [ ] ↑/↓ move the selection, wrapping at both ends; Enter pastes the
      selected entry into the previously focused window; Esc closes.
- [ ] Clicking an entry pastes it into the previously focused window.
- [ ] Selecting an entry when no window was focused before opening the
      menu leaves the text on the clipboard for manual pasting.
- [ ] Paste-back into an application that does not use Ctrl+V: the
      entry lands on the clipboard and the application's own paste
      shortcut works afterwards.
- [ ] Rapidly copying new text while the menu is open does not crash
      or lose the search text.

## Keyboard shortcut

- [ ] The configured shortcut (default Ctrl+Alt+V) toggles the panel
      from the desktop and from a focused application.
- [ ] Changing the shortcut in Preferences takes effect immediately.
- [ ] Clearing the shortcut disables it without breaking the panel icon.
- [ ] An invalid accelerator string is rejected in Preferences and the
      previous value is kept.

## Persistence (opt-in)

- [ ] With "Save history across sessions" off, no file is created under
      `${XDG_STATE_HOME:-~/.local/state}/ubunclip@arslan/`, and logging
      out/in starts with an empty history.
- [ ] With it on, entries survive logout/login; the file has mode
      `0600` and its directory mode `0700`.
- [ ] Turning persistence off deletes the saved file.
- [ ] Expired saved entries are discarded at startup.
- [ ] A corrupt saved history file does not prevent the extension from
      loading (rename/scribble the file, restart the session, check
      the panel still appears).

## Session robustness

- [ ] Locking/unlocking the screen keeps monitoring working.
- [ ] Switching between Wayland windows during copy/paste never pastes
      into the wrong window.
- [ ] Disabling and re-enabling the extension from
      `gnome-extensions` or Tweaks leaves no orphan panel icon or
      keybinding.
- [ ] Journal shows no errors mentioning Ubunclip during the whole
      run: `journalctl --user -b -g ubunclip` (check contents before
      sharing — do not share history file contents).

## Run record

| Date | OS | GNOME Shell | Session | Tester | Result | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| _example_ | Ubuntu 26.04 | 50.1 | wayland | | install/upgrade/clipboard/shortcut/prefs OK | |

Currently supported per `metadata.json`: **GNOME 50** (Ubuntu 26.04).
48 and 49 were declared by earlier builds but have not passed this
checklist; they were removed from `shell-version` until they do.
