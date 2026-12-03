/**
 * Wraps a pure function of an object so that each object is computed once.
 *
 * The cache is keyed by object identity and holds its keys weakly, so entries
 * disappear with their object. This is correct only because elements are
 * immutable: a changed element is a new object and gets fresh values. Mutating
 * a key object after it was cached returns stale results.
 */
export function createDerivedCache<Key extends object, Value>(
	compute: (key: Key) => Value,
): (key: Key) => Value {
	const cache = new WeakMap<Key, Value>();
	return (key) => {
		if (cache.has(key)) return cache.get(key) as Value;
		const value = compute(key);
		cache.set(key, value);
		return value;
	};
}
