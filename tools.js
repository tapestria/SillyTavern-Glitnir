// Turns Glitnir's tools into SillyTavern's. No SillyTavern globals, so the tests can load it.

/** SillyTavern keeps the tools of all extensions in one list. */
export const PREFIX = 'glitnir_';

/** What cannot be undone is asked about first. The other changes are part of play. */
const ASK_FIRST = new Set(['delete_campaign', 'remove_creation']);

/**
 * The server's texts name its tools without the prefix.
 * @param {string[]} names Names of the server's tools
 * @returns {(text: string) => string} Puts the prefix in front of each name in a text
 */
export function prefixer(names) {
    if (!names.length) return text => text;
    const pattern = new RegExp(`(?<![\\w-])(${names.join('|')})(?![\\w-])`, 'g');
    return text => text.replace(pattern, `${PREFIX}$1`);
}

/**
 * @param {object} tool A tool as the server lists it
 * @returns {boolean} Whether the server says that it works without an account
 */
export function isOpen(tool) {
    const schemes = tool._meta?.securitySchemes;
    return Array.isArray(schemes) && schemes.some(scheme => scheme.type === 'noauth');
}

/**
 * @param {object} tool A tool as the server lists it
 * @param {object} use
 * @param {(text: string) => string} use.rename From `prefixer`
 * @param {(name: string, args: object) => Promise<string>} use.call Calls the tool on the server
 * @param {(tool: object, args: object) => Promise<boolean>} use.confirm Asks the user
 * @param {(tool: object) => boolean} use.offered Whether the model gets the tool now
 * @param {(title: string) => string} use.running Text of the toast during a call
 * @returns {object} What `registerFunctionTool` takes
 */
export function toFunctionTool(tool, { rename, call, confirm, offered, running }) {
    const title = tool.title || tool.annotations?.title || tool.name;
    return {
        name: PREFIX + tool.name,
        displayName: title,
        description: rename(tool.description ?? ''),
        parameters: renameTexts(tool.inputSchema ?? { type: 'object', properties: {} }, rename),
        action: async (args) => {
            if (ASK_FIRST.has(tool.name) && !await confirm(tool, args ?? {})) {
                return 'The user declined. Nothing was changed.';
            }
            return rename(await call(tool.name, args ?? {}));
        },
        formatMessage: () => running(title),
        shouldRegister: () => offered(tool),
    };
}

/** Renames in the descriptions of a JSON Schema and leaves everything else. */
function renameTexts(schema, rename) {
    if (Array.isArray(schema)) return schema.map(item => renameTexts(item, rename));
    if (!schema || typeof schema !== 'object') return schema;
    return Object.fromEntries(Object.entries(schema).map(([key, value]) => [
        key,
        key === 'description' && typeof value === 'string' ? rename(value) : renameTexts(value, rename),
    ]));
}
