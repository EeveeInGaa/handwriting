/**
 * The part of the Canvas 2D API the renderer uses. Keeping it narrow makes the
 * renderer easy to test with a small fake context.
 */
export type Context2D = Pick<
	CanvasRenderingContext2D,
	| 'arc'
	| 'beginPath'
	| 'clearRect'
	| 'drawImage'
	| 'fill'
	| 'fillRect'
	| 'fillStyle'
	| 'globalAlpha'
	| 'lineCap'
	| 'lineJoin'
	| 'lineTo'
	| 'lineWidth'
	| 'moveTo'
	| 'setLineDash'
	| 'setTransform'
	| 'stroke'
	| 'strokeStyle'
>;
