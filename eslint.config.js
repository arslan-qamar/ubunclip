import js from '@eslint/js';

// The top-level extension files run inside GNOME Shell (SpiderMonkey /
// GJS), not Node. ESLint only parses them here; it does not execute them.
// `global` is the Shell global object, `console`/`Text{De,En}coder` are
// provided by both GJS and Node.
const gjsGlobals = {
    global: 'writable',
    console: 'readonly',
    TextDecoder: 'readonly',
    TextEncoder: 'readonly',
};

export default [
    {
        ignores: ['dist/**', 'node_modules/**', '*.shell-extension.zip'],
    },
    js.configs.recommended,
    {
        files: ['extension.js', 'history.js', 'prefs.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: gjsGlobals,
        },
    },
    {
        files: ['tests/**/*.js', 'eslint.config.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: {
                console: 'readonly',
                process: 'readonly',
            },
        },
    },
];
