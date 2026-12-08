import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { escapeLike, parseNotesQuery } = require('../../db/notes-query.js');

test('escapeLike escapes LIKE wildcards and the escape character', () => {
	assert.equal(escapeLike('50%_off\\now'), '50\\%\\_off\\\\now');
	assert.equal(escapeLike('plain'), 'plain');
});

test('parseNotesQuery trims q and tag and treats blanks as absent', () => {
	assert.deepEqual(parseNotesQuery({ q: '  meet ', tag: ' work ' }), { q: 'meet', tag: 'work' });
	assert.deepEqual(parseNotesQuery({ q: '   ', tag: '' }), { q: null, tag: null });
	assert.deepEqual(parseNotesQuery({}), { q: null, tag: null });
});

test('parseNotesQuery uses the first value when a param is repeated', () => {
	assert.deepEqual(parseNotesQuery({ q: ['a', 'b'], tag: ['x', 'y'] }), { q: 'a', tag: 'x' });
});
