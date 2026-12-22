import type { Entry } from './components/measurements/types';
import {
	MEASUREMENT_FIELDS,
	measurementDelta,
	type MeasurementChange,
	type MeasurementKey
} from './measurements';

export type CompareRow = {
	label: string;
	current: string;
	currentWhen: string;
	prior: {
		when: string;
		value: string;
		change: MeasurementChange;
		amount: string;
	} | null;
};

function sessionWhen(iso: string, sessions: { measuredOn: string }[]) {
	const monthDay = iso.slice(5);
	const years = new Set(sessions.map((s) => s.measuredOn.slice(0, 4)));
	const clash = sessions.filter((s) => s.measuredOn.slice(5) === monthDay).length > 1;
	return new Date(iso + 'T00:00').toLocaleDateString(undefined, {
		day: 'numeric',
		month: 'short',
		year: clash || years.size > 1 ? 'numeric' : undefined
	});
}

function latestPrior(entries: Entry[], excludeId: string | null, measuredOn: string, key: MeasurementKey) {
	return (
		entries
			.filter((e) => {
				if (excludeId && e.id === excludeId) return false;
				if (e.measuredOn > measuredOn) return false;
				return e[key] != null;
			})
			.at(-1) ?? null
	);
}

/** Each value of a session next to the last earlier one that has it. */
export function buildComparison(
	entries: Entry[],
	excludeId: string | null,
	measuredOn: string,
	current: Partial<Record<MeasurementKey, number | null>>,
	format: (n: number) => string
): CompareRow[] {
	const currentWhen = sessionWhen(measuredOn, [{ measuredOn }]);
	return MEASUREMENT_FIELDS.flatMap((f) => {
		const value = current[f.key];
		if (value == null) return [];
		const prior = latestPrior(entries, excludeId, measuredOn, f.key);
		const delta = prior ? measurementDelta(value, prior[f.key], format) : null;
		return [
			{
				label: f.label,
				current: format(value),
				currentWhen,
				prior:
					prior && delta
						? {
								when: sessionWhen(prior.measuredOn, [prior, { measuredOn }]),
								value: format(prior[f.key] as number),
								...delta
							}
						: null
			}
		];
	});
}
