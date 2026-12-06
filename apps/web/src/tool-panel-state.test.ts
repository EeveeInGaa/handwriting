import { describe, expect, it } from 'vitest';
import { openAfterPress } from './tool-panel-state';

describe('openAfterPress', () => {
	it('opens the panel of the active tool and closes it again', () => {
		expect(openAfterPress(false, true)).toBe(true);
		expect(openAfterPress(true, true)).toBe(false);
	});

	it('leaves the panel as it is when another tool is picked', () => {
		expect(openAfterPress(true, false)).toBe(true);
		expect(openAfterPress(false, false)).toBe(false);
	});
});
