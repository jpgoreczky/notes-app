// US-010: style.css takes every design value from tokens.css.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (name) => readFileSync(new URL(`../../public/${name}`, import.meta.url), 'utf8');
const withoutComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const style = withoutComments(read('style.css'));
const tokens = withoutComments(read('tokens.css'));

test('style.css has no raw colours or sizes', () => {
	const rest = style
		.replace(/@media \(max-width: \d+px\)/g, '') // var() does not work in media queries
		.replace(/\.visually-hidden[^{]*\{[^}]*\}/g, '') // fixed 1px clipping technique
		.replace(/\b[12]px (solid|dashed)\b/g, ''); // hairline borders
	assert.deepEqual(rest.match(/#[0-9a-f]{3,8}\b(?=[^{}]*;)|\b(?:rgb|hsl|oklch)a?\(|-?\b[\d.]+(?:px|r?em|ch|vw|vh)\b/gi) ?? [], []);
});

test('every token used in style.css is defined in tokens.css', () => {
	const defined = new Set([...tokens.matchAll(/(--[\w-]+)\s*:/g)].map((match) => match[1]));
	const used = new Set([...(style + tokens).matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]));
	assert.deepEqual([...used].filter((name) => !defined.has(name)), []);
});
