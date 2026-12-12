import Adw from 'gi://Adw';
import Gio from 'gi://Gio';
import Gtk from 'gi://Gtk';

import {ExtensionPreferences} from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class UbunclipPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();
        const page = new Adw.PreferencesPage({title: 'Clipboard', icon_name: 'edit-paste-symbolic'});
        const history = new Adw.PreferencesGroup({title: 'History'});
        const shortcut = new Adw.PreferencesGroup({title: 'Keyboard shortcut'});
        page.add(history);
        page.add(shortcut);
        window.add(page);

        const limit = Adw.SpinRow.new_with_range(50, 100, 1);
        limit.title = 'Maximum entries';
        history.add(limit);
        settings.bind('history-limit', limit, 'value', Gio.SettingsBindFlags.DEFAULT);

        const expiration = Adw.SpinRow.new_with_range(1, 10080, 1);
        expiration.title = 'Expire entries after (minutes)';
        history.add(expiration);
        settings.bind('expiration-minutes', expiration, 'value', Gio.SettingsBindFlags.DEFAULT);

        const pause = new Adw.SwitchRow({title: 'Pause monitoring'});
        history.add(pause);
        settings.bind('paused', pause, 'active', Gio.SettingsBindFlags.DEFAULT);

        const persist = new Adw.SwitchRow({
            title: 'Save history across sessions',
            subtitle: 'Stores plain-text history in a private local file',
        });
        history.add(persist);
        settings.bind('persist-history', persist, 'active', Gio.SettingsBindFlags.DEFAULT);

        const accelerator = new Adw.EntryRow({
            title: 'Open history (e.g. <Control><Alt>v)',
            text: settings.get_strv('toggle-history')[0] ?? '',
            show_apply_button: true,
        });
        shortcut.add(accelerator);
        accelerator.connect('apply', () => {
            const text = accelerator.text.trim();
            const [valid, key, modifiers] = Gtk.accelerator_parse(text);
            if (text && (!valid || !Gtk.accelerator_valid(key, modifiers))) {
                accelerator.add_css_class('error');
                return;
            }

            accelerator.remove_css_class('error');
            settings.set_strv('toggle-history', text ? [Gtk.accelerator_name(key, modifiers)] : []);
        });
        accelerator.connect('changed', () => accelerator.remove_css_class('error'));
    }
}
