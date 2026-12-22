<script lang="ts" module>
	import { cutoffDate, totalGirthCm } from '$lib/measurements';
	import type { Entry } from './types';

	const CHART_SERIES = [
		{ id: 'weightKg', label: 'Weight', axis: 'w', color: '#e8eee9', fill: false },
		{ id: 'calories', label: 'Calories', axis: 'kcal', color: '#ffb84d', fill: false },
		{ id: 'bodyFatPct', label: 'Body fat', axis: 'bf', color: '#2f7bff', fill: true },
		{ id: 'totalCm', label: 'Total', axis: 'cm', color: '#facc15', fill: false },
		{ id: 'neckCm', label: 'Neck', axis: 'cm', color: '#6ba3ff', fill: false },
		{ id: 'shouldersCm', label: 'Shoulders', axis: 'cm', color: '#c084fc', fill: false },
		{ id: 'chestCm', label: 'Chest', axis: 'cm', color: '#f76b15', fill: false },
		{ id: 'bicepLCm', label: 'Bicep L', axis: 'cm', color: '#ff6b73', fill: false },
		{ id: 'bicepRCm', label: 'Bicep R', axis: 'cm', color: '#ff8fab', fill: false },
		{ id: 'waistCm', label: 'Waist', axis: 'cm', color: '#30d158', fill: false },
		{ id: 'hipsCm', label: 'Hips', axis: 'cm', color: '#ffb224', fill: false },
		{ id: 'thighLCm', label: 'Thigh L', axis: 'cm', color: '#22d3ee', fill: false },
		{ id: 'thighRCm', label: 'Thigh R', axis: 'cm', color: '#2dd4bf', fill: false },
		{ id: 'calfLCm', label: 'Calf L', axis: 'cm', color: '#a3e635', fill: false },
		{ id: 'calfRCm', label: 'Calf R', axis: 'cm', color: '#84cc16', fill: false }
	] as const;

	type SeriesId = (typeof CHART_SERIES)[number]['id'];

	function seriesNumber(e: Entry, id: SeriesId): number | null {
		if (id === 'totalCm') return totalGirthCm(e);
		const value = e[id];
		return value == null ? null : value;
	}

	/** The lines there is something to draw for. */
	export function chartableSeries(entries: Entry[]) {
		return CHART_SERIES.filter((s) => entries.some((e) => seriesNumber(e, s.id) != null));
	}
</script>

<script lang="ts">
	import type { ChartConfiguration } from 'chart.js';
	import Chart from '$lib/components/Chart.svelte';
	import { cmToDisplay, kgToDisplay, type LengthUnit, type WeightUnit } from '$lib/units';

	let { entries, wu, lu }: { entries: Entry[]; wu: WeightUnit; lu: LengthUnit } = $props();

	const available = $derived(chartableSeries(entries));

	type ChartRange = 1 | 3 | 6 | 12 | 'all';

	const CHART_RANGES: { value: ChartRange; label: string }[] = [
		{ value: 1, label: 'Last month' },
		{ value: 3, label: '3 months' },
		{ value: 6, label: '6 months' },
		{ value: 12, label: '1 year' },
		{ value: 'all', label: 'All' }
	];

	let picked = $state<SeriesId[] | null>(null);
	let chartRange = $state<ChartRange>('all');

	const active = $derived.by(() => {
		const ids = new Set(available.map((s) => s.id));
		let fallback: SeriesId[] = ids.has('bodyFatPct')
			? ['bodyFatPct']
			: ids.has('weightKg')
				? ['weightKg']
				: available.map((s) => s.id);
		if (ids.has('totalCm') && !fallback.includes('totalCm')) fallback = [...fallback, 'totalCm'];
		const chosen = (picked ?? fallback).filter((id) => ids.has(id));
		return chosen.length ? chosen : fallback;
	});

	function toggleSeries(id: SeriesId) {
		if (active.includes(id)) {
			if (active.length === 1) return;
			picked = active.filter((x) => x !== id);
		} else {
			picked = [...active, id];
		}
	}

	const chartEntries = $derived.by(() => {
		const shown = entries.filter((e) => active.some((id) => seriesNumber(e, id) != null));
		if (chartRange === 'all') return shown;
		const from = cutoffDate({ months: chartRange });
		return shown.filter((e) => e.measuredOn >= from);
	});

	const config = $derived.by((): ChartConfiguration => {
		const on = new Set(active);
		const series = available.filter((s) => on.has(s.id));
		const show = (axis: 'w' | 'bf' | 'cm' | 'kcal') => series.some((s) => s.axis === axis);
		const pointRadius = chartEntries.length > 18 ? 0 : 3;
		const scales: NonNullable<ChartConfiguration['options']>['scales'] = {
			x: { grid: { display: false }, ticks: { maxRotation: 0, autoSkipPadding: 12 } }
		};
		const axes = (['cm', 'w', 'kcal', 'bf'] as const).filter((axis) => show(axis));
		for (const [i, axis] of axes.entries()) {
			const position = i === 0 ? 'left' : 'right';
			const grid = { display: i === 0, color: '#243040', drawOnChartArea: i === 0 };
			if (axis === 'cm')
				scales.cm = {
					axis: 'y',
					position,
					stack: axis,
					beginAtZero: false,
					grid,
					title: { display: true, text: lu }
				};
			else if (axis === 'w')
				scales.w = {
					axis: 'y',
					position,
					stack: axis,
					beginAtZero: false,
					grid,
					title: { display: true, text: wu }
				};
			else if (axis === 'kcal')
				scales.kcal = {
					axis: 'y',
					position,
					stack: axis,
					beginAtZero: false,
					grid,
					title: { display: true, text: 'kcal' }
				};
			else
				scales.bf = {
					axis: 'y',
					position,
					stack: axis,
					beginAtZero: false,
					grid,
					ticks: { callback: (v) => `${v}%` }
				};
		}

		return {
			type: 'line',
			data: {
				labels: chartEntries.map((e) =>
					new Date(e.measuredOn + 'T00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
				),
				datasets: series.map((s) => ({
					label:
						s.axis === 'w'
							? `Weight (${wu})`
							: s.axis === 'kcal'
								? 'Calories (kcal)'
								: s.axis === 'cm'
									? `${s.label} (${lu})`
									: 'Body fat %',
					data: chartEntries.map((e) => {
						const v = seriesNumber(e, s.id);
						if (v == null) return null;
						if (s.axis === 'w') return Number(kgToDisplay(v, wu));
						if (s.axis === 'cm') return Number(cmToDisplay(v, lu));
						return v;
					}),
					yAxisID: s.axis,
					order: s.fill ? 0 : 1,
					borderColor: s.color,
					backgroundColor: s.fill ? 'rgba(47, 123, 255, 0.18)' : s.color,
					fill: s.fill,
					borderWidth: 2.5,
					tension: 0.3,
					spanGaps: true,
					pointRadius,
					pointHoverRadius: 4
				}))
			},
			options: {
				responsive: true,
				maintainAspectRatio: false,
				interaction: { mode: 'index', intersect: false },
				plugins: { legend: { display: false } },
				scales
			}
		};
	});
</script>

<div class="chart-card">
	<div class="range-picks" role="group" aria-label="Chart date range">
		{#each CHART_RANGES as range (range.value)}
			<button
				type="button"
				aria-pressed={chartRange === range.value}
				onclick={() => (chartRange = range.value)}>{range.label}</button
			>
		{/each}
	</div>
	<div class="picks" role="group" aria-label="Measurements on the chart">
		{#each available as s (s.id)}
			<button type="button" aria-pressed={active.includes(s.id)} onclick={() => toggleSeries(s.id)}>
				<i style:background={s.color}></i>{s.id === 'totalCm' ? `Total ${lu}` : s.label}
			</button>
		{/each}
	</div>
	{#if chartEntries.length > 1}
		<Chart {config} height={230} />
	{:else}
		<p class="chart-empty">Not enough entries in this date range.</p>
	{/if}
</div>

<style>
	.chart-card {
		padding: 0.75rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
	}
	.range-picks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-bottom: 0.65rem;
	}
	.range-picks button {
		padding: 0.3rem 0.65rem;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: transparent;
		color: var(--steel);
		font: inherit;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}
	.range-picks button[aria-pressed='true'] {
		border-color: var(--ink);
		background: var(--ink);
		color: var(--surface);
	}
	.picks {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem;
		margin-bottom: 0.65rem;
	}
	.picks button {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		padding: 0.28rem 0.6rem;
		border: 1px solid var(--line);
		border-radius: 999px;
		background: transparent;
		color: var(--steel);
		font: inherit;
		font-size: 0.78rem;
		font-weight: 700;
		cursor: pointer;
	}
	.picks button[aria-pressed='true'] {
		color: var(--ink);
		border-color: var(--line-strong);
		background: var(--paper-2);
	}
	.picks i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		opacity: 0.35;
	}
	.picks button[aria-pressed='true'] i {
		opacity: 1;
	}
	.chart-empty {
		display: grid;
		min-height: 230px;
		margin: 0;
		place-items: center;
		color: var(--steel);
		font-size: 0.9rem;
	}
</style>
