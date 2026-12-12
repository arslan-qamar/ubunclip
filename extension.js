import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Meta from 'gi://Meta';
import Pango from 'gi://Pango';
import Shell from 'gi://Shell';
import St from 'gi://St';

import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';

import {History, MAX_TEXT_BYTES} from './history.js';

const CLIPBOARD = Meta.SelectionType.SELECTION_CLIPBOARD;
const TEXT_FORMATS = ['text/plain;charset=utf-8', 'UTF8_STRING', 'text/plain'];
const PRIVATE_FORMATS = new Set([
    'application/x-kde-passwordmanagerhint',
    'application/x-keepass',
    'x-kde-passwordmanagerhint',
    'x-kde-keepassxc-browser',
    'org.nspasteboard.concealedtype',
    'org.nspasteboard.transienttype',
]);

class HistoryMenu {
    constructor(onActivate, onPause, onClear, onPreferences) {
        this.indicator = new PanelMenu.Button(0.5, 'Clipboard history', false);
        this.icon = new St.Icon({icon_name: 'edit-paste-symbolic', style_class: 'system-status-icon'});
        this.indicator.add_child(this.icon);
        this.menu = this.indicator.menu;

        const contentItem = new PopupMenu.PopupBaseMenuItem({reactive: false, can_focus: false});
        const content = new St.BoxLayout({vertical: true, style_class: 'ubunclip-content'});
        contentItem.add_child(content);
        this.menu.addMenuItem(contentItem);

        this.search = new St.Entry({hint_text: 'Search clipboard history', can_focus: true});
        this.search.accessible_name = 'Search clipboard history';
        content.add_child(this.search);
        this.scroll = new St.ScrollView({
            style_class: 'ubunclip-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
        });
        this.results = new St.BoxLayout({vertical: true, style_class: 'ubunclip-results'});
        this.scroll.set_child(this.results);
        content.add_child(this.scroll);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());
        this.pause = new PopupMenu.PopupSwitchMenuItem('Pause monitoring', false);
        this.pause.connect('toggled', (_item, paused) => onPause(paused));
        this.menu.addMenuItem(this.pause);
        this.menu.addAction('Clear history', onClear);
        this.menu.addAction('Preferences', onPreferences);

        this.onActivate = onActivate;
        this.history = null;
        this.focusId = 0;
        this.rows = [];
        this.selected = 0;
        this.target = null;
        this.search.clutter_text.connect('text-changed', () => this.render(false));
        this.menu.actor.connect('captured-event', (_actor, event) => this.onKey(event));
        this.menu.connect('open-state-changed', (_menu, open) => {
            if (this.focusId)
                GLib.Source.remove(this.focusId);
            this.focusId = 0;
            if (!open)
                return;

            this.target = global.display.focus_window;
            this.search.set_text('');
            this.render(false);
            // The menu manager takes its grab after this signal handler.
            this.focusId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
                this.focusId = 0;
                this.search.clutter_text.grab_key_focus();
                return GLib.SOURCE_REMOVE;
            });
        });
    }

    destroy() {
        if (this.focusId)
            GLib.Source.remove(this.focusId);
        this.focusId = 0;
        this.indicator.destroy();
    }

    update(history, paused) {
        this.history = history;
        this.pause.setToggleState(paused);
        this.icon.icon_name = paused ? 'media-playback-pause-symbolic' : 'edit-paste-symbolic';
        if (this.menu.isOpen)
            this.render(true);
    }

    render(preserveSelection) {
        const query = this.search.get_text();
        const selectedText = preserveSelection ? this.matches?.[this.selected]?.text : null;
        const focusedRow = this.rows.includes(global.stage.get_key_focus());
        this.matches = this.history.search(query);
        this.selected = Math.max(0, this.matches.findIndex(entry => entry.text === selectedText));
        this.results.destroy_all_children();
        this.rows = this.matches.map(({text}) => {
            const preview = text.trim().slice(0, 240).replace(/\s+/g, ' ');
            const label = new St.Label({text: preview, x_expand: true});
            label.clutter_text.ellipsize = Pango.EllipsizeMode.END;
            const row = new St.Button({
                child: label,
                accessible_name: preview,
                style_class: 'ubunclip-result',
                x_expand: true,
                can_focus: true,
            });
            row.connect('clicked', () => this.onActivate(text, this.target));
            this.results.add_child(row);
            return row;
        });
        if (!this.rows.length)
            this.results.add_child(new St.Label({
                text: query.trim() ? 'No matching entries' : 'Clipboard history is empty',
                style_class: 'ubunclip-empty',
            }));
        if (!preserveSelection)
            this.scroll.vadjustment.value = 0;
        if (focusedRow)
            (this.rows[this.selected] ?? this.search).grab_key_focus();
        this.rows[this.selected]?.add_style_pseudo_class('selected');
    }

    onKey(event) {
        if (event.type() !== Clutter.EventType.KEY_PRESS || !this.rows.length)
            return Clutter.EVENT_PROPAGATE;

        const focus = global.stage.get_key_focus();
        const rowIndex = this.rows.indexOf(focus);
        if (!this.search.contains(focus) && rowIndex < 0)
            return Clutter.EVENT_PROPAGATE;

        const key = event.get_key_symbol();
        if (key === Clutter.KEY_Return || key === Clutter.KEY_KP_Enter) {
            this.onActivate(this.matches[rowIndex < 0 ? this.selected : rowIndex].text, this.target);
            return Clutter.EVENT_STOP;
        }
        if (key !== Clutter.KEY_Up && key !== Clutter.KEY_Down)
            return Clutter.EVENT_PROPAGATE;

        this.rows[this.selected].remove_style_pseudo_class('selected');
        const step = key === Clutter.KEY_Up ? -1 : 1;
        this.selected = ((rowIndex < 0 ? this.selected : rowIndex) + step +
            this.rows.length) % this.rows.length;
        const row = this.rows[this.selected];
        row.add_style_pseudo_class('selected');
        if (rowIndex >= 0)
            row.grab_key_focus();

        const {y1, y2} = row.get_allocation_box();
        const adjustment = this.scroll.vadjustment;
        if (y1 < adjustment.value)
            adjustment.value = y1;
        else if (y2 > adjustment.value + adjustment.page_size)
            adjustment.value = y2 - adjustment.page_size;
        return Clutter.EVENT_STOP;
    }
}

export default class Ubunclip extends Extension {
    enable() {
        this._settings = this.getSettings();
        this._history = new History();
        this._menu = new HistoryMenu(
            (text, target) => this._paste(text, target),
            paused => this._settings.set_boolean('paused', paused),
            () => this._clear(),
            () => this.openPreferences()
        );
        this._selection = global.display.get_selection();
        this._pasteSourceId = 0;
        this._expiryId = 0;
        this._read = null;
        this._ownSource = null;
        this._storagePath = GLib.build_filenamev([GLib.get_user_state_dir(), this.uuid, 'history.json']);

        if (this._settings.get_boolean('persist-history'))
            this._load();
        else
            this._removeSavedHistory();

        this._settingsId = this._settings.connect('changed', (_settings, key) => {
            if (key === 'paused')
                this._cancelRead();
            if (key === 'persist-history' && !this._settings.get_boolean(key))
                this._removeSavedHistory();
            this._update(key !== 'paused');
        });
        this._ownerId = this._selection.connect('owner-changed',
            (_selection, type, owner) => this._ownerChanged(type, owner));

        Main.panel.addToStatusArea(this.uuid, this._menu.indicator);
        Main.wm.addKeybinding('toggle-history', this._settings, Meta.KeyBindingFlags.IGNORE_AUTOREPEAT,
            Shell.ActionMode.NORMAL | Shell.ActionMode.POPUP, () => this._menu.menu.toggle());
        this._update(true);
    }

    disable() {
        Main.wm.removeKeybinding('toggle-history');
        this._selection.disconnect(this._ownerId);
        this._settings.disconnect(this._settingsId);
        this._cancelRead();
        this._cancelPaste();
        if (this._expiryId)
            GLib.Source.remove(this._expiryId);
        this._menu.destroy();
        this._menu = null;
        this._history = null;
        this._ownSource = null;
        this._selection = null;
        this._settings = null;
    }

    _ownerChanged(type, owner) {
        if (type !== CLIPBOARD || owner === this._ownSource)
            return;

        this._cancelPaste();
        this._cancelRead();
        this._ownSource = null;
        if (!owner || this._settings.get_boolean('paused'))
            return;

        const offeredFormats = owner.get_mimetypes();
        const formats = offeredFormats.map(format => format.toLowerCase());
        if (formats.some(format => PRIVATE_FORMATS.has(format)))
            return;
        const mime = TEXT_FORMATS.find(format => formats.includes(format.toLowerCase()));
        if (!mime)
            return;

        const offeredMime = offeredFormats[formats.indexOf(mime.toLowerCase())];
        const output = Gio.MemoryOutputStream.new_resizable();
        const read = new Gio.Cancellable();
        this._read = read;
        this._selection.transfer_async(CLIPBOARD, offeredMime, MAX_TEXT_BYTES + 1, output, read,
            (selection, result) => {
                try {
                    selection.transfer_finish(result);
                    if (this._read !== read)
                        return;

                    output.close(null);
                    const bytes = output.steal_as_bytes();
                    if (bytes.get_size() > MAX_TEXT_BYTES)
                        return;

                    const text = new TextDecoder('utf-8', {fatal: true, ignoreBOM: true})
                        .decode(bytes.get_data());
                    if (this._history.add(text))
                        this._update(true);
                } catch {
                    // Owners can disappear mid-transfer or supply malformed UTF-8.
                } finally {
                    if (this._read === read)
                        this._read = null;
                }
            });
    }

    _cancelRead() {
        this._read?.cancel();
        this._read = null;
    }

    _paste(text, target) {
        this._cancelRead();
        this._cancelPaste();
        this._ownSource = Meta.SelectionSourceMemory.new(
            TEXT_FORMATS[0], new GLib.Bytes(new TextEncoder().encode(text)));
        this._selection.set_owner(CLIPBOARD, this._ownSource);
        this._menu.menu.close();
        if (!target)
            return;

        const modifiers = Clutter.ModifierType.CONTROL_MASK | Clutter.ModifierType.SHIFT_MASK |
            Clutter.ModifierType.MOD1_MASK | Clutter.ModifierType.SUPER_MASK |
            Clutter.ModifierType.MOD4_MASK;
        const deadline = GLib.get_monotonic_time() + 1_000_000;

        // Give the menu grab time to release and keep paste in the original window.
        this._pasteSourceId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 60, () => {
            const focused = global.display.focus_window === target;
            const noModifiers = !(global.get_pointer()[2] & modifiers);
            const keyFocus = global.stage.get_key_focus();
            if (focused && noModifiers && (!keyFocus || keyFocus === global.stage)) {
                const keyboard = Clutter.get_default_backend().get_default_seat()
                    .create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE);
                const timestamp = GLib.get_monotonic_time();
                keyboard.notify_keyval(timestamp, Clutter.KEY_Control_L, Clutter.KeyState.PRESSED);
                keyboard.notify_keyval(timestamp, Clutter.KEY_v, Clutter.KeyState.PRESSED);
                keyboard.notify_keyval(timestamp, Clutter.KEY_v, Clutter.KeyState.RELEASED);
                keyboard.notify_keyval(timestamp, Clutter.KEY_Control_L, Clutter.KeyState.RELEASED);
            } else if (focused && GLib.get_monotonic_time() < deadline) {
                return GLib.SOURCE_CONTINUE;
            }
            this._pasteSourceId = 0;
            return GLib.SOURCE_REMOVE;
        });
    }

    _cancelPaste() {
        if (this._pasteSourceId)
            GLib.Source.remove(this._pasteSourceId);
        this._pasteSourceId = 0;
    }

    _clear() {
        this._cancelRead();
        this._cancelPaste();
        this._history.entries = [];
        this._update(true);
    }

    _update(save) {
        const minutes = this._settings.get_int('expiration-minutes');
        const trimmed = this._history.trim(this._settings.get_int('history-limit'), minutes);
        this._menu.update(this._history, this._settings.get_boolean('paused'));
        if ((save || trimmed) && this._settings.get_boolean('persist-history'))
            this._save();

        if (this._expiryId)
            GLib.Source.remove(this._expiryId);
        this._expiryId = 0;
        const oldest = this._history.entries.at(-1);
        if (oldest) {
            const delay = Math.max(1, oldest.copiedAt + minutes * 60_000 - Date.now());
            this._expiryId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, Math.min(delay, 60_000), () => {
                this._expiryId = 0;
                this._update(false);
                return GLib.SOURCE_REMOVE;
            });
        }
    }

    _load() {
        const file = Gio.File.new_for_path(this._storagePath);
        try {
            const [ok, bytes] = file.load_contents(null);
            if (ok)
                this._history.restore(JSON.parse(new TextDecoder().decode(bytes)));
        } catch (error) {
            if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                console.warn('Ubunclip could not load saved clipboard history');
        }
    }

    _save() {
        if (!this._history.entries.length) {
            this._removeSavedHistory();
            return;
        }
        try {
            if (GLib.mkdir_with_parents(GLib.path_get_dirname(this._storagePath), 0o700) !== 0)
                throw new Error('Unable to create state directory');
            GLib.file_set_contents_full(this._storagePath,
                new TextEncoder().encode(JSON.stringify(this._history.entries)),
                GLib.FileSetContentsFlags.CONSISTENT, 0o600);
        } catch {
            console.warn('Ubunclip could not save clipboard history');
        }
    }

    _removeSavedHistory() {
        try {
            Gio.File.new_for_path(this._storagePath).delete(null);
        } catch (error) {
            if (!error.matches?.(Gio.IOErrorEnum, Gio.IOErrorEnum.NOT_FOUND))
                console.warn('Ubunclip could not remove saved clipboard history');
        }
    }
}
