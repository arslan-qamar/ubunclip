export const MAX_TEXT_BYTES = 32 * 1024;

const SECRET_PATTERNS = [
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----/,
    /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/,
    /\b(?:gh[pousr]_[A-Za-z0-9_]{16,}|github_pat_[A-Za-z0-9_]{16,}|xox[baprs]-[A-Za-z0-9-]{10,}|(?:AKIA|ASIA)[A-Z0-9]{16}|AIza[A-Za-z0-9_-]{35}|glpat-[A-Za-z0-9_-]{16,}|sk-[A-Za-z0-9_-]{20,}|sk_(?:live|test)_[A-Za-z0-9]{12,})\b/,
    /\b(?:pass(?:word|phrase|wd)?|(?:api|access|refresh|auth|client|private)[ _-]?(?:key|token|secret)|secret|token)["']?\s*[:=]\s*["']?[^\s"',;]+/i,
    /\b(?:Bearer|Basic)[ \t]+[A-Za-z0-9+/_=.-]{8,}/i,
    /:\/\/[^\s/:@]+:[^\s/@]+@/,
];

export function acceptsText(text) {
    if (typeof text !== 'string' || text.length > MAX_TEXT_BYTES ||
        !text.trim() || text.includes('\0') ||
        new TextEncoder().encode(text).length > MAX_TEXT_BYTES ||
        SECRET_PATTERNS.some(pattern => pattern.test(text)))
        return false;

    // Common generated passwords and unlabelled opaque tokens.
    const value = text.trim();
    const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^\w]/]
        .filter(pattern => pattern.test(value)).length;
    return !(
        (/^[!-~]{8,128}$/.test(value) && classes === 4) ||
        (/^[\w+/=-]{24,}$/.test(value) && /\d/.test(value)));
}

export class History {
    entries = [];

    add(text, copiedAt = Date.now()) {
        if (!acceptsText(text))
            return false;

        this.entries = [{text, copiedAt}, ...this.entries.filter(entry => entry.text !== text)];
        return true;
    }

    trim(limit, minutes, now = Date.now()) {
        const previousLength = this.entries.length;
        const cutoff = now - minutes * 60_000;
        this.entries = this.entries.filter(entry => entry.copiedAt > cutoff).slice(0, limit);
        return this.entries.length !== previousLength;
    }

    restore(entries, now = Date.now()) {
        if (!Array.isArray(entries))
            throw new Error('Invalid history format');

        const seen = new Set();
        this.entries = entries
            .filter(entry => entry && Number.isSafeInteger(entry.copiedAt) &&
                entry.copiedAt > 0 && entry.copiedAt <= now && acceptsText(entry.text))
            .sort((a, b) => b.copiedAt - a.copiedAt)
            .filter(entry => {
                if (seen.has(entry.text))
                    return false;
                seen.add(entry.text);
                return true;
            });
    }

    search(query) {
        const needle = query.trim().toLowerCase();
        return this.entries.filter(entry => entry.text.toLowerCase().includes(needle));
    }
}
