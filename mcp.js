// A small client for one stateless MCP server that answers each POST with JSON, as Glitnir does.
// It has no SillyTavern globals, so the tests can load it.

/** The newest protocol version this client was written for. The server may answer with an older one. */
const PROTOCOL_VERSION = '2025-11-25';
/** More pages than this mean that the server repeats itself. */
const MAX_PAGES = 20;

/** @typedef {'key' | 'busy' | 'server' | 'connection'} Kind What went wrong */

export class McpError extends Error {
    /**
     * @param {Kind} kind
     * @param {string} message
     */
    constructor(kind, message) {
        super(message);
        this.name = 'McpError';
        this.kind = kind;
    }
}

export class McpClient {
    #send;
    #version = null;
    #lastId = 0;

    /**
     * @param {(headers: Record<string, string>, body: object) => Promise<Response>} send Delivers one POST
     */
    constructor(send) {
        this.#send = send;
    }

    /**
     * @param {string} method
     * @param {object} [params]
     * @returns {Promise<any>} The `result` of the answer
     * @throws {McpError}
     */
    async request(method, params) {
        const id = ++this.#lastId;
        const headers = { 'Accept': 'application/json, text/event-stream' };
        if (this.#version) {
            headers['MCP-Protocol-Version'] = this.#version;
        }

        let response;
        try {
            response = await this.#send(headers, { jsonrpc: '2.0', id, method, ...(params && { params }) });
        } catch (error) {
            throw new McpError('connection', error?.message || String(error));
        }
        if (response.status === 401 || response.status === 403) {
            throw new McpError('key', `HTTP ${response.status}`);
        }
        if (response.status === 429) {
            throw new McpError('busy', 'HTTP 429');
        }

        const answer = await response.json().catch(() => null);
        if (answer?.error) {
            throw new McpError('server', answer.error.message || `Error ${answer.error.code}`);
        }
        if (!response.ok || answer?.id !== id || !answer.result) {
            throw new McpError('server', `HTTP ${response.status}`);
        }
        return answer.result;
    }

    /** @returns {Promise<{instructions: string, version: string}>} What the server says about itself */
    async initialize() {
        this.#version = null;
        const result = await this.request('initialize', {
            protocolVersion: PROTOCOL_VERSION,
            capabilities: {},
            clientInfo: { name: 'SillyTavern-Glitnir', version: '0.1.0' },
        });
        this.#version = result.protocolVersion ?? null;
        return { instructions: result.instructions ?? '', version: result.serverInfo?.version ?? '' };
    }

    /** @returns {Promise<object[]>} */
    async listTools() {
        const tools = [];
        let cursor;
        for (let page = 0; page < MAX_PAGES; page++) {
            const result = await this.request('tools/list', cursor ? { cursor } : undefined);
            tools.push(...(result.tools ?? []));
            cursor = result.nextCursor;
            if (!cursor) break;
        }
        return tools;
    }

    /**
     * Never repeated by itself: a call whose answer got lost may have taken effect.
     * @param {string} name
     * @param {object} args
     * @returns {Promise<string>} The text of the reply, also when the tool refused
     */
    async callTool(name, args) {
        const result = await this.request('tools/call', { name, arguments: args });
        return (result.content ?? [])
            .filter(part => part.type === 'text')
            .map(part => part.text)
            .join('\n\n');
    }

    /**
     * The server lists its tools for any key. Only a tool that needs the account shows a wrong or revoked one.
     * @param {string} name A tool that needs the account and changes nothing
     * @returns {Promise<boolean>} False only when the server refused the key
     */
    async acceptsKey(name) {
        try {
            await this.request('tools/call', { name, arguments: {} });
        } catch (error) {
            return error.kind !== 'key';
        }
        return true;
    }
}
