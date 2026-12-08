import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readListState, listStateToSearch } from '../../public/list-state.js';

test('readListState reads q, tag and page from a query string', () => {
	assert.deepEqual(readListState('?q=trip&tag=travel&page=2'), { q: 'trip', tag: 'travel', page: 2 });
	assert.deepEqual(readListState(''), { q: '', tag: '', page: 1 });
	assert.deepEqual(readListState('?page=abc'), { q: '', tag: '', page: 1 });
	assert.deepEqual(readListState('?page=0'), { q: '', tag: '', page: 1 });
	assert.deepEqual(readListState('?q=a+b%2Bc'), { q: 'a b+c', tag: '', page: 1 });
});

test('listStateToSearch omits empty values and page 1', () => {
	assert.equal(listStateToSearch({ q: 'trip', tag: 'travel', page: 2 }), '?q=trip&tag=travel&page=2');
	assert.equal(listStateToSearch({ q: '', tag: '', page: 1 }), '');
	assert.equal(listStateToSearch({ q: 'a b', tag: '', page: 1 }), '?q=a+b');
});

import { pageItems } from '../../public/list-state.js';

test('pageItems lists every page when there are few', () => {
	assert.deepEqual(pageItems(1, 1), [1]);
	assert.deepEqual(pageItems(2, 5), [1, 2, 3, 4, 5]);
	assert.deepEqual(pageItems(4, 7), [1, 2, 3, 4, 5, 6, 7]);
});

test('pageItems keeps first, last and neighbours of the current page, with gaps', () => {
	assert.deepEqual(pageItems(1, 20), [1, 2, '…', 20]);
	assert.deepEqual(pageItems(10, 20), [1, '…', 9, 10, 11, '…', 20]);
	assert.deepEqual(pageItems(20, 20), [1, '…', 19, 20]);
	assert.deepEqual(pageItems(3, 20), [1, 2, 3, 4, '…', 20]);
});
