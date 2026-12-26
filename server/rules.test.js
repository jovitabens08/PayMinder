import { test } from 'node:test';
import assert from 'node:assert';
import { options, split, safe } from './rules.js';
const inv = { client: 'Acme', cents: 100000, dueDate: '2026-12-01' };
const today = '2026-12-20';

test('very late recommends a final notice', () => assert.equal(options(inv, today)[0], 'final'));
test('never goes softer', () => assert.deepEqual(options({ ...inv, highest: 3 }, today), ['final', 'plan']));
test('cooldown blocks emails', () => assert.deepEqual(options({ ...inv, lastContacted: '2026-12-19' }, today), []));
test('not yet due gets a heads-up', () => assert.deepEqual(options(inv, '2026-11-28'), ['heads_up']));
test('split adds up', () => assert.equal(split(100000, today).reduce((n, p) => n + p.cents, 0), 100000));
test('wrong amount is rejected', () => assert.equal(safe('Please pay $999.00', inv, []), false));
