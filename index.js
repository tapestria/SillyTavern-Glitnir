// Glitnir: RPG Tools for SillyTavern.
//
// Gives the model Glitnir's tools as function tools. SillyTavern's own server sends the
// requests (`providerRequests`), so the browser never sees the key and no server plugin
// is needed.

import { McpClient, McpError } from './mcp.js';
import { isOpen, prefixer, toFunctionTool } from './tools.js';

const MODULE = 'glitnir';
/** A header of its own: Glitnir's sign-in for other apps uses `Authorization`. */
const KEY_HEADER = 'X-Glitnir-Key';
/** A turn in a fight takes several calls. SillyTavern's default is 5. */
const ENOUGH_ROUNDS = 10;
/** Reads only, and needs the account: it tells whether the key works. */
const KEY_TEST = 'list_campaigns';
// `extension_prompt_types.IN_PROMPT`, which the context does not offer.
const IN_PROMPT = 0;

const DEFAULTS = Object.freeze({
    enabled: true,
    tools: 'all',
    // Without a control: for people who host the server themselves.
    url: 'https://mcp.tapestria.quest/mcp',
});

/** Names of the function tools that are registered now. */
let registered = [];
/** Counts the attempts to connect, so that an old one that ends late changes nothing. */
let attempt = 0;
let started = false;

const context = () => SillyTavern.getContext();

function getSettings() {
    const { extensionSettings } = context();
    // Glitnir's address and choices, never the key: SillyTavern's server keeps that.
    extensionSettings[MODULE] = { ...DEFAULTS, ...extensionSettings[MODULE] };
    return extensionSettings[MODULE];
}

function makeClient() {
    return new McpClient((headers, body) => context().providerRequests.send({
        url: getSettings().url,
        headers,
        body,
        auth: { mode: 'header', name: KEY_HEADER },
    }));
}

const keysPage = () => new URL('/f/keys', getSettings().url).href;

/** @returns {string} What went wrong, for the user and for the model */
function explain(error) {
    const { t } = context();
    const kind = error instanceof McpError ? error.kind : 'connection';
    switch (kind) {
        case 'key': return t`Glitnir did not accept the key for this tool. Keys are made at ${keysPage()}`;
        case 'busy': return t`Too many Glitnir calls. Try again in a minute.`;
        case 'server': return t`Glitnir error: ${error.message}`;
        default: return t`Could not reach Glitnir.`;
    }
}

function offered(tool) {
    const settings = getSettings();
    return settings.enabled && (settings.tools === 'all' || isOpen(tool));
}

async function confirmTool(tool, args) {
    const { t, Popup, POPUP_RESULT } = context();
    const answer = await Popup.show.confirm(
        t`${asHtml(tool.title || tool.name)}? This action cannot be undone.`,
        `<pre>${asHtml(JSON.stringify(args, null, 2))}</pre>`,
    );
    return answer === POPUP_RESULT.AFFIRMATIVE;
}

/** The popup takes HTML, and the model wrote the arguments. */
function asHtml(text) {
    const element = document.createElement('div');
    element.textContent = text;
    return element.innerHTML;
}

function setInstructions(text) {
    context().setExtensionPrompt(MODULE, text, IN_PROMPT, 0, false, undefined,
        () => getSettings().enabled && context().isToolCallingSupported());
}

function disconnect() {
    const { unregisterFunctionTool } = context();
    registered.forEach(name => unregisterFunctionTool(name));
    registered = [];
    setInstructions('');
}

/** Reads Glitnir's list of tools and registers them in place of the earlier ones. */
async function connect() {
    const mine = ++attempt;
    const { t, providerRequests, registerFunctionTool } = context();
    const settings = getSettings();
    if (!settings.enabled) {
        disconnect();
        showStatus('');
        return;
    }
    if (!providerRequests.hasKey(settings.url)) {
        disconnect();
        showStatus(t`No key saved.`);
        return;
    }

    showStatus(t`Connecting...`);
    const client = makeClient();
    try {
        const { instructions, version } = await client.initialize();
        const tools = await client.listTools();
        const keyWorks = await client.acceptsKey(KEY_TEST);
        if (mine !== attempt) return;

        disconnect();
        const rename = prefixer(tools.map(tool => tool.name));
        for (const tool of tools) {
            const definition = toFunctionTool(tool, {
                rename,
                call: (name, args) => callTool(client, name, args),
                confirm: confirmTool,
                offered,
                running: title => t`Glitnir: ${title}`,
            });
            registerFunctionTool(definition);
            registered.push(definition.name);
        }
        setInstructions(rename(instructions));
        showStatus(keyWorks
            ? t`Connected to Glitnir ${version}. Tools: ${tools.length}`
            : t`Glitnir did not accept the key. Only rules and dice work. Keys are made at ${keysPage()}`);
    } catch (error) {
        if (mine !== attempt) return;
        console.error('[Glitnir] Could not connect', error);
        disconnect();
        showStatus(explain(error));
    }
}

async function callTool(client, name, args) {
    try {
        return await client.callTool(name, args);
    } catch (error) {
        // SillyTavern hands the text of an error to the model.
        throw new Error(explain(error), { cause: error });
    }
}

function showStatus(text) {
    $('#glitnir_status').text(text);
    showHint();
}

/** Names the setting of SillyTavern that keeps the tools from working, if there is one. */
function showHint() {
    const { t, isToolCallingSupported, chatCompletionSettings } = context();
    let hint = '';
    if (registered.length && !isToolCallingSupported()) {
        hint = t`Requires a Chat Completion model with function calling, and "Enable function calling".`;
    } else if (registered.length && chatCompletionSettings.tool_call_recurse_limit < ENOUGH_ROUNDS) {
        hint = t`Fights can take more tool calls. Set "Tool Call Recurse Limit" to ${ENOUGH_ROUNDS} or higher.`;
    }
    $('#glitnir_hint').text(hint);
}

async function addPanel() {
    const { renderExtensionTemplateAsync, providerRequests, saveSettingsDebounced, t } = context();
    // SillyTavern names the folder after the address of the repository, which may be a fork's.
    const folder = decodeURIComponent(new URL('.', import.meta.url).pathname.split('/').at(-2));
    const settings = getSettings();
    $('#extensions_settings2').append(await renderExtensionTemplateAsync(`third-party/${folder}`, 'settings'));

    $('#glitnir_enabled').prop('checked', settings.enabled).on('input', function () {
        getSettings().enabled = $(this).prop('checked');
        saveSettingsDebounced();
        connect();
    });
    $('#glitnir_tools').val(settings.tools).on('change', function () {
        getSettings().tools = String($(this).val());
        saveSettingsDebounced();
    });
    $('#glitnir_buttons').prepend(providerRequests.createKeyButton(settings.url, { label: t`Glitnir Key` }));
    $('#glitnir_connect').on('click', connect);
    // The settings that the hint speaks of have no event of their own.
    $('.glitnir-settings .inline-drawer-toggle').on('click', showHint);
}

export async function onActivate() {
    if (started) return;
    started = true;
    const { eventSource, eventTypes, providerRequests } = context();
    getSettings();
    await addPanel();

    const onKey = (key) => {
        if (key === providerRequests.getKeyName(getSettings().url)) connect();
    };
    for (const name of ['SECRET_WRITTEN', 'SECRET_DELETED', 'SECRET_ROTATED']) {
        eventSource.on(eventTypes[name], onKey);
    }
    for (const name of ['CHATCOMPLETION_SOURCE_CHANGED', 'CHATCOMPLETION_MODEL_CHANGED', 'MAIN_API_CHANGED']) {
        eventSource.on(eventTypes[name], showHint);
    }
    // Nobody waits for it: SillyTavern stays usable while Glitnir answers.
    eventSource.on(eventTypes.APP_READY, () => { connect(); });
}

/** For "Clean extension data". The key stays in SillyTavern's key manager. */
export function onClean() {
    const { extensionSettings, saveSettingsDebounced } = context();
    disconnect();
    delete extensionSettings[MODULE];
    saveSettingsDebounced();
}
