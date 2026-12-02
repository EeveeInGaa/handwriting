/**
 * Sources of identity and time are injected so the core stays deterministic.
 * The host provides real ones (for example `crypto.randomUUID`), tests provide fakes.
 */
export type IdGenerator = () => string;

export type Clock = {
	/** Milliseconds since the Unix epoch. */
	now(): number;
};
