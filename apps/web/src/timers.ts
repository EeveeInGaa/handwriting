/** Timer functions, injected so tests run without real time. */
export type Timers = {
	setTimeout(callback: () => void, delay: number): number;
	clearTimeout(handle: number): void;
};
