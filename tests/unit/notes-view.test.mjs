import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { previewText, PREVIEW_LENGTH } from '../../public/notes-view.js';

test('previewText returns null for bodies within the preview length', () => {
	assert.equal(previewText('short body'), null);
	assert.equal(previewText('a'.repeat(PREVIEW_LENGTH)), null);
});

test('previewText cuts long bodies at a word boundary and adds an ellipsis', () => {
	const body = 'word '.repeat(60).trim();
	const preview = previewText(body);
	assert.ok(preview.endsWith('…'));
	assert.ok(preview.length <= PREVIEW_LENGTH + 1);
	assert.ok(!preview.slice(0, -1).endsWith(' '));
	assert.ok(body.startsWith(preview.slice(0, -1)));
});

test('previewText hard-cuts when there is no late word boundary', () => {
	const body = 'x'.repeat(300);
	assert.equal(previewText(body), `${'x'.repeat(PREVIEW_LENGTH)}…`);
});

for (const file of ["public/app.js", "public/notes-view.js", "public/auth-ui.js", "public/list-state.js"]) {
	test(`${file} uses no HTML-string sinks or inline handlers`, async () => {
		const source = await readFile(new URL(`../../${file}`, import.meta.url), 'utf8');
		assert.doesNotMatch(source, /\.(innerHTML|outerHTML)\b|insertAdjacentHTML|document\.write/);
		assert.doesNotMatch(source, /\son[a-z]+=/i);
	});
}
