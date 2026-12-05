import type { ReactNode } from 'react';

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
	return (
		<fieldset>
			<legend className="mb-1.5 font-semibold text-sm">{legend}</legend>
			<div className={LAYOUTS[columns ?? 'row']}>
				{options.map((option) => (
					<label
						key={option.value}
						title={option.label}
						className="relative grid h-9 min-w-9 cursor-pointer touch-manipulation place-items-center rounded-full px-1 text-sm outline-ink hover:bg-surface has-checked:bg-surface has-checked:ring-2 has-checked:ring-ink has-focus-visible:outline-2 has-focus-visible:outline-offset-2"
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
							<span className="px-2">{option.label}</span>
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
