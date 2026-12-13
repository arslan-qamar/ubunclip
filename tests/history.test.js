import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {describe, test} from 'node:test';

import {History, MAX_TEXT_BYTES, acceptsText} from '../history.js';

// All credential-shaped strings below are synthetic test values invented
// for this file. Token-shaped values are built dynamically so that no
// literal resembles a real credential in source form.

describe('acceptsText: ordinary text', () => {
    test('accepts plain sentences and short snippets', () => {
        assert.equal(acceptsText('hello world'), true);
        assert.equal(acceptsText('The meeting is at 3pm in room 204.'), true);
        assert.equal(acceptsText('https://example.invalid/article?id=42'), true);
        assert.equal(acceptsText('run: make test'), true);
    });

    test('accepts text mentioning sensitive topics without a credential shape', () => {
        assert.equal(acceptsText('password rotation is scheduled for Monday'), true);
        assert.equal(acceptsText('token bucket algorithm notes'), true);
    });

    test('rejects non-strings, empty and whitespace-only text', () => {
        assert.equal(acceptsText(undefined), false);
        assert.equal(acceptsText(null), false);
        assert.equal(acceptsText(42), false);
        assert.equal(acceptsText(''), false);
        assert.equal(acceptsText('   \n\t '), false);
    });

    test('rejects text containing a NUL byte', () => {
        assert.equal(acceptsText('before\u0000after'), false);
    });

    test('enforces the byte limit, including multibyte characters', () => {
        assert.equal(acceptsText('a'.repeat(MAX_TEXT_BYTES)), true);
        assert.equal(acceptsText('a'.repeat(MAX_TEXT_BYTES + 1)), false);
        // 2-byte characters: half the character count still exceeds the byte limit.
        assert.equal(acceptsText('é'.repeat(MAX_TEXT_BYTES / 2 + 1)), false);
        assert.equal(acceptsText('é'.repeat(MAX_TEXT_BYTES / 2)), true);
    });
});

describe('acceptsText: synthetic secrets are rejected', () => {
    const syntheticSecrets = [
        ['private key header', '-----BEGIN SYNTHETIC PRIVATE KEY-----\nabc123\n-----END SYNTHETIC PRIVATE KEY-----'],
        ['JWT-shaped token', 'eyJsynthetic.header.payloadpart'],
        ['Bearer token', 'Authorization: Bearer synthetic-test-token-123'],
        ['Basic credentials', 'Basic ' + Buffer.from('synthetic-user:synthetic-pass').toString('base64')],
        ['labelled password', 'password=synthetic-test-value'],
        ['labelled api key', 'api_key: synthetic-test-value-123'],
        ['URL with embedded password', 'https://synthetic-user:synthetic-pass@example.invalid/path'],
        ['GitHub-token-shaped value', 'ghp_' + 'A'.repeat(24)],
        ['AWS-access-key-shaped value', 'AKIA' + 'A'.repeat(16)],
        ['OpenAI-key-shaped value', 'sk-' + 'a'.repeat(24)],
        ['GitLab-token-shaped value', 'glpat-' + 'a'.repeat(20)],
    ];

    for (const [label, value] of syntheticSecrets) {
        test(`rejects ${label}`, () => {
            assert.equal(acceptsText(value), false, label);
        });
    }

    test('rejects generated-password-shaped strings', () => {
        // 20 printable characters spanning all four character classes.
        assert.equal(acceptsText('Xk9#mQ2$vL8!pR4&zN7@'), false);
    });

    test('rejects long opaque tokens containing digits', () => {
        assert.equal(acceptsText('aB3dE6gH9jK2mN5pQ8sT1vW4xY7zA0bC3'), false);
    });
});

describe('History.add', () => {
    test('stores newest first and reports acceptance', () => {
        const history = new History();
        assert.equal(history.add('first entry'), true);
        assert.equal(history.add('second entry'), true);
        assert.deepEqual(history.entries.map(e => e.text), ['second entry', 'first entry']);
    });

    test('returns false and stores nothing for rejected text', () => {
        const history = new History();
        assert.equal(history.add('password=synthetic-test-value'), false);
        assert.equal(history.add(''), false);
        assert.deepEqual(history.entries, []);
    });

    test('duplicate text moves to the top and renews its timestamp', () => {
        const history = new History();
        history.add('alpha', 1_000);
        history.add('beta', 2_000);
        assert.equal(history.add('alpha', 3_000), true);
        assert.deepEqual(history.entries, [
            {text: 'alpha', copiedAt: 3_000},
            {text: 'beta', copiedAt: 2_000},
        ]);
    });
});

describe('History.trim (retention policy)', () => {
    test('drops entries older than the retention window', () => {
        const history = new History();
        const now = 100 * 60_000;
        history.add('old entry', now - 61 * 60_000);
        history.add('fresh entry', now);
        assert.equal(history.trim(75, 60, now), true);
        assert.deepEqual(history.entries.map(e => e.text), ['fresh entry']);
    });

    test('an entry exactly at the cutoff is dropped', () => {
        const history = new History();
        const now = 100 * 60_000;
        history.add('edge entry', now - 60 * 60_000);
        history.trim(75, 60, now);
        assert.deepEqual(history.entries, []);
    });

    test('enforces the entry limit, keeping the newest', () => {
        const history = new History();
        for (let i = 0; i < 5; i++)
            history.add(`entry ${i}`, 1_000 + i);
        assert.equal(history.trim(2, 60, 10_000), true);
        assert.deepEqual(history.entries.map(e => e.text), ['entry 4', 'entry 3']);
    });

    test('returns false when nothing was trimmed', () => {
        const history = new History();
        history.add('only entry', 5_000);
        assert.equal(history.trim(75, 60, 6_000), false);
        assert.equal(history.entries.length, 1);
    });
});

describe('History.search', () => {
    test('matches case-insensitively across the full text', () => {
        const history = new History();
        history.add('Deploy to Production');
        history.add('buy groceries');
        assert.deepEqual(history.search('production').map(e => e.text), ['Deploy to Production']);
        assert.deepEqual(history.search('TO').map(e => e.text), ['Deploy to Production']);
    });

    test('empty query returns every entry', () => {
        const history = new History();
        history.add('one');
        history.add('two');
        assert.equal(history.search('').length, 2);
        assert.equal(history.search('   ').length, 2);
    });
});

describe('History.restore', () => {
    const now = 1_000_000;

    test('throws on a non-array payload', () => {
        const history = new History();
        assert.throws(() => history.restore('not-an-array', now), /Invalid history format/);
        assert.throws(() => history.restore(null, now), /Invalid history format/);
    });

    test('keeps valid entries newest-first and removes duplicates', () => {
        const history = new History();
        history.restore([
            {text: 'older', copiedAt: now - 2_000},
            {text: 'newer', copiedAt: now - 1_000},
            {text: 'older', copiedAt: now - 500},
        ], now);
        assert.deepEqual(history.entries.map(e => e.text), ['older', 'newer']);
    });

    test('drops malformed, future, expired-by-filter and secret entries', () => {
        const history = new History();
        history.restore([
            {text: 'valid entry', copiedAt: now - 1_000},
            {text: 'future entry', copiedAt: now + 1_000},
            {text: 'zero timestamp', copiedAt: 0},
            {text: 'fractional timestamp', copiedAt: now - 0.5},
            {text: 'password=synthetic-test-value', copiedAt: now - 1_000},
            {text: '', copiedAt: now - 1_000},
            {copiedAt: now - 1_000},
            null,
            'a bare string',
        ], now);
        assert.deepEqual(history.entries.map(e => e.text), ['valid entry']);
    });

    test('round-trips entries produced by add()', () => {
        const source = new History();
        source.add('first', now - 2_000);
        source.add('second', now - 1_000);
        const restored = new History();
        restored.restore(JSON.parse(JSON.stringify(source.entries)), now);
        assert.deepEqual(restored.entries, source.entries);
    });
});
