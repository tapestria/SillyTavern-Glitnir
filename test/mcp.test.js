import assert from 'node:assert/strict';
import test from 'node:test';

import { McpClient, McpError } from '../mcp.js';

const json = (body, status = 200) => new Response(JSON.stringify(body), { status });
const answer = (body, result) => json({ jsonrpc: '2.0', id: body.id, result });

test('sends the version that the server chose, from the second request on', async () => {
    const seen = [];
    const client = new McpClient(async (headers, body) => {
        seen.push(headers['MCP-Protocol-Version']);
        return answer(body, body.method === 'initialize'
            ? { protocolVersion: '2025-06-18', instructions: 'Hello', serverInfo: { version: '1.2.3' } }
            : { tools: [] });
    });
    assert.deepEqual(await client.initialize(), { instructions: 'Hello', version: '1.2.3' });
    await client.listTools();
    assert.deepEqual(seen, [undefined, '2025-06-18']);
});

test('reads all pages of the list of tools', async () => {
    const client = new McpClient(async (_, body) => answer(body, body.params?.cursor
        ? { tools: [{ name: 'b' }] }
        : { tools: [{ name: 'a' }], nextCursor: 'more' }));
    assert.deepEqual((await client.listTools()).map(tool => tool.name), ['a', 'b']);
});

test('ends when the server repeats its pages', async () => {
    const client = new McpClient(async (_, body) => answer(body, { tools: [{ name: 'a' }], nextCursor: 'x' }));
    assert.equal((await client.listTools()).length, 20);
});

test('gives the text of a reply, also of a refusal', async () => {
    const client = new McpClient(async (_, body) => answer(body, {
        isError: true,
        content: [{ type: 'text', text: 'No.' }, { type: 'image', data: '' }, { type: 'text', text: 'Try this.' }],
    }));
    assert.equal(await client.callTool('x', {}), 'No.\n\nTry this.');
});

const failures = [
    ['a refused key', async () => new Response('no', { status: 401 }), 'key'],
    ['too many calls', async () => new Response('', { status: 429 }), 'busy'],
    ['an error of the protocol', async () => json({ error: { code: -32602, message: 'Bad cell' } }, 400), 'server'],
    ['a page instead of JSON', async () => new Response('<html>'), 'server'],
    ['the answer to another request', async () => json({ id: 99, result: {} }), 'server'],
    ['no connection', async () => { throw new Error('offline'); }, 'connection'],
];
for (const [what, send, kind] of failures) {
    test(`tells ${what} apart, and calls once`, async () => {
        let calls = 0;
        const client = new McpClient((...args) => { calls++; return send(...args); });
        await assert.rejects(client.callTool('x', {}), error => error instanceof McpError && error.kind === kind);
        assert.equal(calls, 1);
    });
}

test('knows a refused key from other trouble', async () => {
    const asked = [];
    const accepts = send => new McpClient(async (_, body) => {
        asked.push(body.params);
        return send(body);
    }).acceptsKey('list_campaigns');
    assert.equal(await accepts(async () => new Response('no', { status: 401 })), false);
    assert.equal(await accepts(async () => new Response('', { status: 429 })), true);
    assert.equal(await accepts(async body => answer(body, { content: [] })), true);
    assert.deepEqual(asked[0], { name: 'list_campaigns', arguments: {} });
});
