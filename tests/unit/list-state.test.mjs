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
