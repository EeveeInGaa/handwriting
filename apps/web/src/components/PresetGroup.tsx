import type { ReactNode } from 'react';
import { useContext } from 'react';
import { CompactContext } from './compact-context';

export type PresetOption<T extends string | number> = {
	readonly value: T;
	/** Accessible name; also the visible text when there is no preview. */
	readonly label: string;
	/** A picture of the value, hidden from assistive technology. */
	readonly preview?: ReactNode;
};

type PresetGroupProps<T extends string | number> = {
	readonly legend: string;
	/** Groups the radio buttons, so arrow keys move between them. */
	readonly name: string;
	readonly options: readonly PresetOption<T>[];
	/** `undefined` checks no choice, for example when selected strokes differ. */
	readonly value: T | undefined;
	readonly onChange: (value: T) => void;
	/** Lays the choices out in a fixed number of columns instead of one wrapping row. */
	readonly columns?: 2 | 4;
};

const LAYOUTS = {
	row: 'flex flex-wrap gap-1',
	2: 'grid grid-cols-2 gap-1',
	4: 'grid w-fit grid-cols-4 gap-1',
} as const;

/**
 * A row of choices built on native radio buttons: the browser provides arrow
 * key navigation and announces the name, the selection and the position
 * ("Red, selected, 2 of 8"). The inputs are visually hidden; their labels show
 * the selection and the keyboard focus.
 */
export function PresetGroup<T extends string | number>({
	legend,
	name,
	options,
	value,
	onChange,
	columns,
}: PresetGroupProps<T>) {
	const compact = useContext(CompactContext);
	// Pictures (colors, widths) explain themselves; words need their heading.
	const words = options.every((option) => option.preview === undefined);
	const layout = compact
		? 'flex flex-col items-center gap-1'
		: LAYOUTS[columns ?? 'row'];
	const choice = compact
		? words
			? 'min-h-7 w-full px-0 py-1 text-center text-xs leading-tight'
			: 'size-9 px-1'
		: 'h-9 min-w-9 px-1 text-sm';
	// Without a checked choice (a mixed selection) the heading says why.
	const legendClass = !compact
		? 'mb-1.5 font-semibold text-sm'
		: words || value === undefined
			? 'mb-1 text-center font-semibold text-xs'
			: 'sr-only';

	return (
		<fieldset>
			<legend className={legendClass}>{legend}</legend>
			<div className={layout}>
				{options.map((option) => (
					<label
						key={option.value}
						title={option.label}
						className={`relative grid ${choice} cursor-pointer touch-manipulation place-items-center rounded-full outline-ink hover:bg-surface has-checked:bg-surface has-checked:ring-2 has-checked:ring-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2`}
					>
						<input
							type="radio"
							name={name}
							value={option.value}
							checked={option.value === value}
							onChange={() => onChange(option.value)}
							className="sr-only"
						/>
						{option.preview === undefined ? (
							<span className={compact ? 'px-1' : 'px-2'}>{option.label}</span>
						) : (
							<>
								<span className="sr-only">{option.label}</span>
								<span aria-hidden="true" className="contents">
									{option.preview}
								</span>
							</>
						)}
					</label>
				))}
			</div>
		</fieldset>
	);
}
