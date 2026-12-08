import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { escapeLike, parseNotesQuery, parsePage, PAGE_SIZE, pageInfo } = require('../../db/notes-query.js');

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

test('parsePage treats missing, non-numeric, and < 1 values as page 1', () => {
	for (const value of [undefined, '', 'abc', '0', '-2', '2.5', '1e3', ['x']]) assert.equal(parsePage(value), 1, String(value));
	assert.equal(parsePage('2'), 2);
	assert.equal(parsePage(['3', '4']), 3);
});

test('pageInfo reports page size 10 and at least one page', () => {
	assert.equal(PAGE_SIZE, 10);
	assert.deepEqual(pageInfo(1, 37), { page: 1, pageSize: 10, total: 37, totalPages: 4 });
	assert.deepEqual(pageInfo(1, 0), { page: 1, pageSize: 10, total: 0, totalPages: 1 });
	assert.deepEqual(pageInfo(2, 20), { page: 2, pageSize: 10, total: 20, totalPages: 2 });
});
