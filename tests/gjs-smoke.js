// GJS runtime smoke test for the platform-independent history logic.
//
// Run with: gjs -m tests/gjs-smoke.js
// Exits non-zero (uncaught exception) on the first failed assertion.
//
// This exercises history.js under the real GJS/SpiderMonkey runtime.
// It does NOT load extension.js/prefs.js: those need a running GNOME
// Shell session and are covered by docs/manual-testing.md instead.
import {History, MAX_TEXT_BYTES, acceptsText} from '../history.js';

function check(condition, message) {
    if (!condition)
        throw new Error(`gjs-smoke: FAILED: ${message}`);
}

check(typeof MAX_TEXT_BYTES === 'number' && MAX_TEXT_BYTES === 32 * 1024,
    'MAX_TEXT_BYTES is 32 KiB');
check(acceptsText('a plain clipboard entry') === true, 'accepts ordinary text');
check(acceptsText('') === false, 'rejects empty text');
check(acceptsText('password=synthetic-test-value') === false,
    'rejects a labelled synthetic credential');

const history = new History();
check(history.add('first entry', 1_000) === true, 'add first entry');
check(history.add('second entry', 2_000) === true, 'add second entry');
check(history.add('first entry', 3_000) === true, 're-add duplicate');
check(history.entries.length === 2, 'duplicate does not create a second entry');
check(history.entries[0].text === 'first entry' && history.entries[0].copiedAt === 3_000,
    'duplicate moves to top with renewed timestamp');
check(history.search('SECOND').length === 1, 'search is case-insensitive');
check(history.trim(75, 60, 3_000 + 61 * 60_000) === true, 'trim reports expiry');
check(history.entries.length === 0, 'expired entries are removed');

console.log('gjs-smoke: OK');
