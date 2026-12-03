import { describe, expect, it, vi } from 'vitest';
import { createDerivedCache } from './derived-cache';

describe('createDerivedCache', () => {
	it('computes once per object and returns the same value afterwards', () => {
		const compute = vi.fn((key: { n: number }) => ({ doubled: key.n * 2 }));
		const get = createDerivedCache(compute);
		const key = { n: 4 };

		const first = get(key);
		const second = get(key);

		expect(first).toEqual({ doubled: 8 });
		expect(second).toBe(first);
		expect(compute).toHaveBeenCalledTimes(1);
	});

	it('treats an equal copy as a different object and computes fresh values', () => {
		const compute = vi.fn((key: { n: number }) => ({ doubled: key.n * 2 }));
		const get = createDerivedCache(compute);
		const key = { n: 4 };

		get(key);
		const changed = get({ ...key, n: 5 });

		expect(changed).toEqual({ doubled: 10 });
		expect(compute).toHaveBeenCalledTimes(2);
	});

	it('caches a result that is undefined, too', () => {
		const compute = vi.fn((_key: object) => undefined);
		const get = createDerivedCache(compute);
		const key = {};

		get(key);
		get(key);

		expect(compute).toHaveBeenCalledTimes(1);
	});

	it('keeps separate caches apart', () => {
		const getA = createDerivedCache((key: { n: number }) => key.n + 1);
		const getB = createDerivedCache((key: { n: number }) => key.n * 10);
		const key = { n: 3 };

		expect(getA(key)).toBe(4);
		expect(getB(key)).toBe(30);
	});
});
