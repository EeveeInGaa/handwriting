export type Point = {
	readonly x: number;
	readonly y: number;
};

/** Axis-aligned rectangle in document units. Edges belong to it (closed on all sides). */
export type Bounds = {
	readonly minX: number;
	readonly minY: number;
	readonly maxX: number;
	readonly maxY: number;
};
