import { describe, expect, it } from 'vitest';
import css from './theme.css?raw';

/** The `--color-*` tokens of `theme.css` as `#rrggbb`, with references to other tokens resolved. */
function readTokens(source: string): ReadonlyMap<string, string> {
	const tokens = new Map<string, string>();
	for (const [, name, value] of source.matchAll(
		/(--color-[\w-]+):\s*([^;]+);/g,
	)) {
		if (name !== undefined && value !== undefined)
			tokens.set(name, value.trim());
	}
	function resolve(name: string): string {
		const value = tokens.get(name) ?? '';
		const reference = /^var\((--[\w-]+)\)$/.exec(value);
		return reference?.[1] === undefined ? value : resolve(reference[1]);
	}
	return new Map([...tokens.keys()].map((name) => [name, resolve(name)]));
}

const tokens = readTokens(css);

function color(name: string): readonly [number, number, number] {
	const hex = tokens.get(`--color-${name}`);
	if (hex === undefined || !/^#[0-9a-f]{6}$/i.test(hex)) {
		throw new Error(`--color-${name} must be a #rrggbb color, got ${hex}`);
	}
	return [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as [
		number,
		number,
		number,
	];
}

/** Relative luminance as WCAG 2.2 defines it. */
function luminance([red, green, blue]: readonly [
	number,
	number,
	number,
]): number {
	const [r, g, b] = [red, green, blue].map((channel) => {
		const value = channel / 255;
		return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	}) as [number, number, number];
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(
	a: readonly [number, number, number],
	b: readonly [number, number, number],
): number {
	const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
		number,
		number,
	];
	return (light + 0.05) / (dark + 0.05);
}

/** `top` laid over `bottom` with the given opacity, for text such as `text-ink/70`. */
function over(
	top: readonly [number, number, number],
	bottom: readonly [number, number, number],
	opacity: number,
): readonly [number, number, number] {
	return top.map((channel, at) =>
		Math.round(channel * opacity + (bottom[at] ?? 0) * (1 - opacity)),
	) as unknown as [number, number, number];
}

const PAPERS = ['ivory', 'white', 'cream', 'gray', 'blue'].map(
	(id) => `paper-${id}`,
);
/** WCAG 2.2 AA: text needs 4.5, graphics and focus indicators need 3. */
const TEXT = 4.5;
const GRAPHIC = 3;

describe('the design tokens', () => {
	it('keep text and icons readable on the paper and on the surface', () => {
		for (const background of ['surface', ...PAPERS]) {
			expect(
				ratio(color('ink'), color(background)),
				background,
			).toBeGreaterThan(TEXT);
		}
	});

	it('keep the hints, set at 70 percent ink, readable on the paper of panels', () => {
		for (const paper of PAPERS) {
			const hint = over(color('ink'), color(paper), 0.7);
			expect(ratio(hint, color(paper)), paper).toBeGreaterThan(TEXT);
		}
	});

	it('keep the active tool and the "Cleared" hint readable (paper on ink)', () => {
		expect(ratio(color('paper'), color('ink'))).toBeGreaterThan(TEXT);
	});

	it('keep the focus outline and the selection visible on every paper and the surface', () => {
		for (const background of ['surface', ...PAPERS]) {
			expect(
				ratio(color('ink'), color(background)),
				background,
			).toBeGreaterThan(GRAPHIC);
		}
		for (const paper of PAPERS) {
			expect(ratio(color('selection'), color(paper)), paper).toBeGreaterThan(
				GRAPHIC,
			);
		}
	});

	it('keep the info panel readable over the darkest ink it can lie on', () => {
		// The panel is 90 percent paper, so even over a black stroke the text keeps its contrast.
		for (const paper of PAPERS) {
			const panel = over(color(paper), color('pen-graphite'), 0.9);
			expect(ratio(color('ink'), panel), paper).toBeGreaterThan(TEXT);
		}
	});
});
