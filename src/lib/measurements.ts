export const MEASUREMENT_FIELDS = [
	{ key: 'neckCm', label: 'Neck', bf: true },
	{ key: 'waistCm', label: 'Waist', bf: true, hint: 'at the navel' },
	{ key: 'hipsCm', label: 'Hips', bf: true, hint: 'widest point' },
	{ key: 'shouldersCm', label: 'Shoulders', optional: true },
	{ key: 'chestCm', label: 'Chest' },
	{ key: 'bicepLCm', label: 'Bicep L' },
	{ key: 'bicepRCm', label: 'Bicep R' }
] as const;

export type MeasurementKey = (typeof MEASUREMENT_FIELDS)[number]['key'];

export function measurementFieldOptional(field: (typeof MEASUREMENT_FIELDS)[number]) {
	return 'optional' in field && field.optional;
}

/** Circumferences that add into a session total. Height is not included. */
export const GIRTH_KEYS = [
	'neckCm',
	'shouldersCm',
	'chestCm',
	'bicepLCm',
	'bicepRCm',
	'waistCm',
	'hipsCm',
	'thighLCm',
	'thighRCm',
	'calfLCm',
	'calfRCm'
] as const;

export function totalGirthCm(
	entry: Partial<Record<(typeof GIRTH_KEYS)[number], number | null>>
): number | null {
	let sum = 0;
	let count = 0;
	for (const key of GIRTH_KEYS) {
		const value = entry[key];
		if (value != null && Number.isFinite(value)) {
			sum += value;
			count++;
		}
	}
	return count ? sum : null;
}

export type MeasurementChange = 'up' | 'down' | 'same' | 'missing';

/** Change between two stored values after they are shown in display units. Same displayed value is unchanged. */
export function measurementDelta(
	current: number,
	previous: number | null | undefined,
	format: (n: number) => string
): { change: MeasurementChange; amount: string } {
	if (previous == null || !Number.isFinite(previous)) return { change: 'missing', amount: '' };
	const shownCurrent = format(current);
	const shownPrevious = format(previous);
	if (shownCurrent === '' || shownPrevious === '' || shownCurrent === shownPrevious)
		return { change: 'same', amount: '' };
	const delta = Number(shownCurrent) - Number(shownPrevious);
	if (!Number.isFinite(delta) || delta === 0) return { change: 'same', amount: '' };
	const amount = String(Math.round(Math.abs(delta) * 10) / 10);
	return { change: delta > 0 ? 'up' : 'down', amount };
}

export type Measured = Partial<Record<MeasurementKey | 'weightKg' | 'bodyFatPct' | 'calories', number | null>>;

function hasMeasure(e: Measured) {
	return MEASUREMENT_FIELDS.some((f) => e[f.key] != null) || e.bodyFatPct != null;
}

export function isWeightOnly(e: Measured) {
	return e.weightKg != null && e.calories == null && !hasMeasure(e);
}

export function isCaloriesOnly(e: Measured) {
	return e.calories != null && e.weightKg == null && !hasMeasure(e);
}

/** A change as "+1.2" or "−0.5"; nothing when it is too small to show. */
export function signedDelta(d: number | null, conv: (n: number) => string) {
	if (d == null || Math.abs(d) < 0.05) return '';
	return `${d > 0 ? '+' : '−'}${conv(Math.abs(d))}`;
}

export function isoDay(d: Date) {
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export type Span = { months: number } | { weeks: number };

/** The day `span` before today, as YYYY-MM-DD. A month back keeps the day of the month, clamped to that month's end. */
export function cutoffDate(span: Span) {
	const cutoff = new Date();
	cutoff.setHours(0, 0, 0, 0);
	if ('weeks' in span) {
		cutoff.setDate(cutoff.getDate() - span.weeks * 7);
	} else {
		const day = cutoff.getDate();
		cutoff.setDate(1);
		cutoff.setMonth(cutoff.getMonth() - span.months);
		const lastDay = new Date(cutoff.getFullYear(), cutoff.getMonth() + 1, 0).getDate();
		cutoff.setDate(Math.min(day, lastDay));
	}
	return isoDay(cutoff);
}
