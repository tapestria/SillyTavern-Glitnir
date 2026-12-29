import assert from 'node:assert/strict';
import test from 'node:test';

import { isOpen, prefixer, toFunctionTool } from '../tools.js';

const use = (changes = {}) => ({
    rename: prefixer(['roll_dice', 'delete_campaign']),
    call: async (name, args) => `${name} ${JSON.stringify(args)}: see roll_dice`,
    confirm: async () => true,
    offered: () => true,
    running: title => `Glitnir: ${title}`,
    ...changes,
});

test('puts the prefix before whole names only', () => {
    const rename = prefixer(['get_story', 'roll_dice']);
    assert.equal(rename('Call roll_dice, not my_roll_dice or roll_dices.'),
        'Call glitnir_roll_dice, not my_roll_dice or roll_dices.');
    assert.equal(prefixer([])('roll_dice'), 'roll_dice');
});

test('makes a function tool', async () => {
    const tool = toFunctionTool({
        name: 'roll_dice',
        title: 'Roll dice',
        description: 'Like roll_dice.',
        inputSchema: {
            type: 'object',
            properties: { description: { type: 'string', description: 'For roll_dice', enum: ['roll_dice'] } },
        },
    }, use());
    assert.equal(tool.name, 'glitnir_roll_dice');
    assert.equal(tool.displayName, 'Roll dice');
    assert.equal(tool.description, 'Like glitnir_roll_dice.');
    // Values stay as the server knows them.
    assert.deepEqual(tool.parameters.properties.description,
        { type: 'string', description: 'For glitnir_roll_dice', enum: ['roll_dice'] });
    assert.equal(tool.formatMessage(), 'Glitnir: Roll dice');
    assert.equal(await tool.action({ dice: '2d6' }), 'glitnir_roll_dice {"dice":"2d6"}: see glitnir_roll_dice');
});

test('asks before it deletes, and calls nothing after a no', async () => {
    const calls = [];
    const make = answer => toFunctionTool({ name: 'delete_campaign' }, use({
        confirm: async () => answer,
        call: async name => { calls.push(name); return 'Deleted.'; },
    }));
    assert.match(await make(false).action({ name: 'x' }), /declined/);
    assert.deepEqual(calls, []);
    assert.equal(await make(true).action({ name: 'x' }), 'Deleted.');
    assert.deepEqual(calls, ['delete_campaign']);
});

test('knows the tools that need no account', () => {
    assert.equal(isOpen({ _meta: { securitySchemes: [{ type: 'noauth' }] } }), true);
    assert.equal(isOpen({ _meta: { securitySchemes: [{ type: 'oauth2' }] } }), false);
    assert.equal(isOpen({}), false);
});
