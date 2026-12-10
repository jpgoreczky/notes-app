// US-010: style.css has no raw colours, sizes or type values; they come from tokens.css.
// Percentages used for layout and flex numbers are allowed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const COLOURS = /#[0-9a-f]{3,8}\b(?=[^{}]*[;}])|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix)\(/gi;
const LENGTHS = /-?(?<![\w.-])[\d.]+(?:px|r?em|r?lh|r?ch|r?ex|pt|pc|cm|mm|in|[sld]?v(?:w|h|i|b|min|max))\b/gi;
// These properties may only hold a token or one of the keywords below.
const TOKEN_ONLY = /^(?:color|background(?:-color)?|border(?:-\w+)*-color|font-(?:size|weight|family)|line-height|letter-spacing|opacity|box-shadow)$/;
const TOKEN_VALUE = /^(?:var\(--[\w-]+\)|none|inherit|transparent|currentColor|1|CanvasText|ButtonText|Highlight)$/;
const BORDER = /^border(?:-(?:top|right|bottom|left))?$/;
const BORDER_VALUE = /^(?:0|none|[12]px (?:solid|dashed) (?:var\(--[\w-]+\)|CanvasText|Highlight))$/;

function rawValues(css) {
	const rest = css
		.replace(/\/\*[\s\S]*?\*\//g, '')
		.replace(/@media \(max-width: \d+px\)/g, '') // var() does not work in media queries
		.replace(/\.visually-hidden[^{]*\{[^}]*\}/g, ''); // fixed 1px clipping technique
	const found = [...rest.matchAll(/(?<=[{;]\s*)([a-z-]+)\s*:\s*([^;{}]+?)\s*(?=[;}])/gi)]
		.filter(([, name, value]) => (TOKEN_ONLY.test(name) && !TOKEN_VALUE.test(value)) || (BORDER.test(name) && !BORDER_VALUE.test(value)))
		.map(([declaration]) => declaration);
	const withoutBorderWidths = rest.replace(/\b[12]px (?=solid|dashed)/g, '');
	return [...found, ...(withoutBorderWidths.match(COLOURS) ?? []), ...(withoutBorderWidths.match(LENGTHS) ?? [])];
}

test('style.css has no raw colours, sizes or type values', () => {
	assert.deepEqual(rawValues(readFileSync(new URL('../../public/style.css', import.meta.url), 'utf8')), []);
});

for (const declaration of [
	'color: red', 'color: #fff', 'background: white', 'background: oklab(0.5 0 0)', 'border: 1px solid red', 'border-color: #123456',
	'font-weight: 600', 'line-height: 1.4', 'opacity: .5', 'font-size: 90%', 'font-family: Arial', 'padding: 3px', 'margin: 0 1.5rem',
	'width: 50dvh', 'outline: 3px solid var(--color-accent)', 'fill: color-mix(in oklab, red, blue)'
]) {
	test(`the raw value check catches "${declaration}"`, () => {
		assert.notDeepEqual(rawValues(`a { display: block; ${declaration} }`), []);
	});
}
