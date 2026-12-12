# Ubunclip

Ubunclip is a native GNOME Shell clipboard history extension for GNOME Shell 48–50. It reads the clipboard through Mutter inside the Wayland session. It needs no daemon, external clipboard tool, or network access.

## Install from source

Run these commands from the repository root.

```sh
gnome-extensions pack --extra-source=history.js --force
gnome-extensions install --force ubunclip@arslan.shell-extension.zip
```

Log out and back in so GNOME Shell discovers the extension, then run:

```sh
gnome-extensions enable ubunclip@arslan
gnome-extensions prefs ubunclip@arslan
```

The ZIP created by `gnome-extensions pack` can be attached to a GitHub release or submitted for review on GNOME Extensions.

## Use

- Click the top-bar clipboard icon or press **Ctrl+Alt+V**. Type to search the full text of each entry. Use **↑ / ↓** to move through results, **Enter** to paste, or **Esc** to close. Clicking a result also pastes.
- Selecting a result puts its original text on the clipboard and sends **Ctrl+V** to the application window that was focused before the menu opened, if it is still focused. For applications with a different paste shortcut, use the application's own shortcut after selecting the entry.
- **Pause monitoring** stops recording new copies. **Clear history** removes the recorded entries, including the saved file if present. It leaves the current system clipboard available for ordinary pasting.
- In **Preferences**, set the retention window, keep between 50 and 100 entries, change the shortcut, or enable local persistence. The defaults are 75 entries and a 60-minute lifetime. Copying the same text again moves it to the top and renews its lifetime.

## What is recorded

Ubunclip records plain-text clipboard offers up to 32 KiB. It skips known password-manager formats and recognizable private keys, JWTs, API tokens, labelled credentials, and some generated passwords. This is best-effort filtering. Some secrets look like ordinary text and some ordinary text resembles a secret. Pause monitoring before copying sensitive material.

History stays in memory by default. Opt-in persistence stores unencrypted JSON in `${XDG_STATE_HOME:-$HOME/.local/state}/ubunclip@arslan/history.json`, in a file created with mode `0600`. Turning persistence off removes the saved file. Entries expire by time since capture and expired saved entries are discarded at startup.
