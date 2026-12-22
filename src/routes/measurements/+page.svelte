<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import { navyBodyFat } from '$lib/bodyfat';
	import CompareSheet from '$lib/components/measurements/CompareSheet.svelte';
	import DeleteEntry from '$lib/components/measurements/DeleteEntry.svelte';
	import EntryList from '$lib/components/measurements/EntryList.svelte';
	import MeasurementsChart, { chartableSeries } from '$lib/components/measurements/MeasurementsChart.svelte';
	import { buildComparison, type CompareRow } from '$lib/measurement-compare';
	import {
		cutoffDate,
		isCaloriesOnly,
		isoDay,
		isWeightOnly,
		MEASUREMENT_FIELDS,
		measurementFieldOptional,
		signedDelta,
		type MeasurementKey,
		type Span
	} from '$lib/measurements';
	import { copyText } from '$lib/clipboard';
	import { measurementsTsv } from '$lib/export-text';
	import { toast, toastFormError } from '$lib/toast.svelte';
	import { cmToDisplay, displayToCm, kgToDisplay } from '$lib/units';

	let { data } = $props();

	type Entry = (typeof data.entries)[number];

	const COPY_RANGES: { label: string; span: Span | null }[] = [
		{ label: 'Last 2 weeks', span: { weeks: 2 } },
		{ label: 'Last month', span: { months: 1 } },
		{ label: 'Last 3 months', span: { months: 3 } },
		{ label: 'Last 6 months', span: { months: 6 } },
		{ label: 'All', span: null }
	];

	const wu = $derived(data.prefs?.weightUnit ?? 'kg');
	const lu = $derived(data.prefs?.lengthUnit ?? 'cm');
	const sex = $derived(data.prefs?.sex ?? 'male');

	let copying = $state(false);
	let copyOpen = $state(false);
	let weightOpen = $state(false);
	let caloriesOpen = $state(false);
	let measureOpen = $state(false);
	let compareOpen = $state(false);
	let calcBf = $state(false);
	let editing = $state<Entry | null>(null);
	let vals = $state<Record<string, string>>({});
	let placeholders = $state<Entry | null>(null);

	const newest = $derived([...data.entries].reverse());
	const latestWeight = $derived(newest.find((e) => e.weightKg != null) ?? null);
	const latestCalories = $derived(newest.find((e) => e.calories != null) ?? null);
	const latestBf = $derived(newest.find((e) => e.bodyFatPct != null) ?? null);
	const firstBf = $derived(data.entries.find((e) => e.bodyFatPct != null) ?? null);
	const latestMeasure = $derived(
		newest.find((e) => MEASUREMENT_FIELDS.some((f) => e[f.key] != null) || e.bodyFatPct != null) ?? null
	);
	const latestSummary = $derived(newest.find((e) => isCompleteSet(e)) ?? null);

	const preview = $derived(
		calcBf
			? navyBodyFat({
					sex,
					heightCm: displayToCm(vals.height, lu),
					neckCm: displayToCm(vals.neckCm, lu),
					waistCm: displayToCm(vals.waistCm, lu),
					hipsCm: displayToCm(vals.hipsCm, lu)
				})
			: null
	);

	function today() {
		return isoDay(new Date());
	}

	function isCompleteSet(e: Entry) {
		return MEASUREMENT_FIELDS.every((f) => measurementFieldOptional(f) || e[f.key] != null);
	}

	function openWeight(entry: Entry | null = null) {
		editing = entry;
		vals = {
			measuredOn: entry?.measuredOn ?? today(),
			weight: entry ? kgToDisplay(entry.weightKg, wu) : '',
			notes: entry?.notes ?? ''
		};
		placeholders = entry ?? latestWeight;
		weightOpen = true;
	}

	function openCalories(entry: Entry | null = null) {
		editing = entry;
		vals = {
			measuredOn: entry?.measuredOn ?? today(),
			calories: entry?.calories != null ? String(entry.calories) : '',
			notes: entry?.notes ?? ''
		};
		placeholders = entry ?? latestCalories;
		caloriesOpen = true;
	}

	function openMeasure(entry: Entry | null = null) {
		editing = entry;
		const base = entry ?? latestMeasure;
		const v: Record<string, string> = {
			measuredOn: entry?.measuredOn ?? today(),
			height: cmToDisplay(entry?.heightCm ?? data.prefs?.heightCm, lu),
			notes: entry?.notes ?? ''
		};
		for (const f of MEASUREMENT_FIELDS) v[f.key] = entry ? cmToDisplay(entry[f.key], lu) : '';
		vals = v;
		placeholders = base;
		calcBf = entry ? entry.bodyFatPct != null : true;
		measureOpen = true;
	}

	function openEntry(e: Entry) {
		if (isCaloriesOnly(e)) openCalories(e);
		else if (isWeightOnly(e)) openWeight(e);
		else openMeasure(e);
	}

	const charted = $derived(data.entries.length > 1 && chartableSeries(data.entries).length > 0);

	const copyChoices = $derived(
		COPY_RANGES.map((range) => {
			const from = range.span ? cutoffDate(range.span) : null;
			return { label: range.label, entries: from ? data.entries.filter((e) => e.measuredOn >= from) : data.entries };
		})
	);

	const closeSheet = () => {
		editing = null;
	};

	let compareRows = $state<CompareRow[]>([]);

	async function copyMeasurements(entries: Entry[]) {
		if (!entries.length || copying) return;
		copying = true;
		try {
			await copyText(measurementsTsv(entries, wu, lu));
			copyOpen = false;
			toast(`Copied ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}.`);
		} catch {
			toast('Couldn’t copy measurements.', 'error');
		} finally {
			copying = false;
		}
	}

	function openLastSummary() {
		const entry = latestSummary;
		if (!entry) return;
		compareRows = buildComparison(
			data.entries,
			entry.id,
			entry.measuredOn,
			Object.fromEntries(MEASUREMENT_FIELDS.map((f) => [f.key, entry[f.key]])),
			(n) => cmToDisplay(n, lu)
		);
		compareOpen = true;
	}
</script>

<svelte:head><title>Measurements · Shtrong</title></svelte:head>

<div class="page">
	<div class="page-head">
		<div>
			<p class="eyebrow">Body</p>
			<h1>Measurements</h1>
		</div>
		<div class="actions">
			{#if data.entries.length}
				<button class="btn" type="button" onclick={() => (copyOpen = true)}>
					<Icon name="copy" size={18} />Copy
				</button>
			{/if}
			{#if latestSummary}
				<button class="btn" type="button" onclick={openLastSummary}>
					<Icon name="list" size={18} />Last summary
				</button>
			{/if}
			<button class="btn" onclick={() => openWeight()}><Icon name="plus" size={18} />Weight</button>
			<button class="btn" onclick={() => openCalories()}><Icon name="plus" size={18} />Calories</button>
			<button class="btn primary" onclick={() => openMeasure()}><Icon name="plus" size={18} />Measure</button>
		</div>
	</div>

	<section class="summary">
		<button type="button" class="bf" onclick={() => openMeasure()}>
			<span class="eyebrow">Body fat · US Navy</span>
			{#if latestBf}
				<strong class="num">{latestBf.bodyFatPct}<small>%</small></strong>
				{#if firstBf && firstBf !== latestBf && firstBf.bodyFatPct != null && latestBf.bodyFatPct != null}
					<span class="chg num">
						{signedDelta(latestBf.bodyFatPct - firstBf.bodyFatPct, (n) => n.toFixed(1) + ' pts')} since {new Date(
							firstBf.measuredOn + 'T00:00'
						).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}
					</span>
				{/if}
			{:else}
				<strong>—</strong>
				<span class="chg">Tap to log neck, waist{sex === 'female' ? ', hips' : ''} and height.</span>
			{/if}
		</button>
		<button type="button" class="wt" onclick={() => openWeight()}>
			<span class="eyebrow">Weight</span>
			{#if latestWeight?.weightKg != null}
				<strong class="num">{kgToDisplay(latestWeight.weightKg, wu)}<small>{wu}</small></strong>
			{:else}
				<strong>—</strong>
			{/if}
			<span class="chg muted">Tap to log weight</span>
		</button>
		<button type="button" class="wt" onclick={() => openCalories()}>
			<span class="eyebrow">Calories</span>
			{#if latestCalories?.calories != null}
				<strong class="num">{latestCalories.calories.toLocaleString()}<small>kcal</small></strong>
			{:else}
				<strong>—</strong>
			{/if}
			<span class="chg muted">Tap to log calories</span>
		</button>
	</section>

	{#if charted}
		<MeasurementsChart entries={data.entries} {wu} {lu} />
	{/if}

	<section class="section">
		<h2>Entries</h2>
		{#if newest.length}
			<EntryList entries={data.entries} {wu} {lu} onopen={openEntry} />
		{:else}
			<p class="empty">No entries yet. Log weight, calories, and measurements separately whenever you take them.</p>
		{/if}
	</section>
</div>

<Sheet
	bind:open={weightOpen}
	title={editing ? 'Edit weight' : 'Log weight'}
	onclose={closeSheet}
>
	<form
		method="POST"
		action="?/saveWeight"
		class="stack"
		use:enhance={() =>
			async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'failure') toastFormError(result.data);
				if (result.type === 'success') weightOpen = false;
			}}
	>
		{#if editing}<input type="hidden" name="id" value={editing.id} />{/if}
		<label class="field">Date<input type="date" name="measuredOn" required bind:value={vals.measuredOn} /></label>
		<label class="field">
			Weight ({wu})
			<input
				name="weight"
				inputmode="decimal"
				required
				data-autofocus
				placeholder={kgToDisplay(placeholders?.weightKg, wu)}
				bind:value={vals.weight}
			/>
		</label>
		<label class="field">Notes<textarea name="notes" rows="2" bind:value={vals.notes}></textarea></label>
		<button class="btn primary block">{editing ? 'Save weight' : 'Log weight'}</button>
	</form>
	{#if editing}
		<DeleteEntry id={editing.id} ondeleted={() => (weightOpen = false)} />
	{/if}
	</Sheet>

	<Sheet
		bind:open={caloriesOpen}
		title={editing ? 'Edit calories' : 'Log calories'}
		onclose={closeSheet}
	>
		<form
			method="POST"
			action="?/saveCalories"
			class="stack"
			use:enhance={() =>
				async ({ result, update }) => {
					await update({ reset: false });
					if (result.type === 'failure') toastFormError(result.data);
					if (result.type === 'success') caloriesOpen = false;
				}}
		>
			{#if editing}<input type="hidden" name="id" value={editing.id} />{/if}
			<label class="field">Date<input type="date" name="measuredOn" required bind:value={vals.measuredOn} /></label>
			<label class="field">
				Calories (kcal)
				<input
					name="calories"
					inputmode="numeric"
					required
					data-autofocus
					placeholder={placeholders?.calories != null ? String(placeholders.calories) : ''}
					bind:value={vals.calories}
				/>
			</label>
			<label class="field">Notes<textarea name="notes" rows="2" bind:value={vals.notes}></textarea></label>
			<button class="btn primary block">{editing ? 'Save calories' : 'Log calories'}</button>
		</form>
		{#if editing}
			<DeleteEntry id={editing.id} ondeleted={() => (caloriesOpen = false)} />
		{/if}
	</Sheet>

	<Sheet
		bind:open={measureOpen}
	title={editing ? 'Edit measurements' : 'Log measurements'}
	onclose={closeSheet}
>
	<form
		method="POST"
		action="?/saveMeasurements"
		class="stack"
		use:enhance={() => {
			const entries = data.entries;
			const excludeId = editing?.id ?? null;
			const measuredOn = vals.measuredOn;
			const current = Object.fromEntries(
				MEASUREMENT_FIELDS.map((f) => [f.key, displayToCm(vals[f.key], lu)])
			) as Record<MeasurementKey, number | null>;
			const complete = MEASUREMENT_FIELDS.every((f) => measurementFieldOptional(f) || current[f.key] != null);
			return async ({ result, update }) => {
				await update({ reset: false });
				if (result.type === 'failure') toastFormError(result.data);
				if (result.type === 'success') {
					measureOpen = false;
					if (complete) {
						compareRows = buildComparison(entries, excludeId, measuredOn, current, (n) => cmToDisplay(n, lu));
						compareOpen = true;
					}
				}
			};
		}}
	>
		{#if editing}<input type="hidden" name="id" value={editing.id} />{/if}

		<label class="bf-toggle">
			<input type="checkbox" name="calcBf" value="1" bind:checked={calcBf} />
			<span>Calculate body fat %</span>
		</label>
		{#if calcBf}
			<div class="bf-preview" class:ready={preview != null}>
				<span class="eyebrow">Body fat estimate</span>
				<strong class="num">{preview != null ? `${preview}%` : '—'}</strong>
				<span class="muted">
					US Navy method · {sex}{sex === 'female' ? ' (neck, waist, hips, height)' : ' (neck, waist, height)'} ·
					<a href="/settings">change</a>
				</span>
			</div>
		{/if}

		<div class="grid">
			<label class="field">Date<input type="date" name="measuredOn" required bind:value={vals.measuredOn} /></label>
			<label class="field"
				>Height ({lu})<input
					name="height"
					inputmode="decimal"
					bind:value={vals.height}
					placeholder={calcBf ? 'needed for BF%' : ''}
				/></label
			>
			{#each MEASUREMENT_FIELDS as f (f.key)}
				<label class="field" class:bf-field={calcBf && 'bf' in f && (f.key !== 'hipsCm' || sex === 'female')}>
					{f.label} ({lu}{measurementFieldOptional(f) ? ', optional' : ''})
					<input
						name={f.key}
						inputmode="decimal"
						placeholder={cmToDisplay(placeholders?.[f.key], lu) || ('hint' in f ? f.hint : '')}
						bind:value={vals[f.key]}
					/>
				</label>
			{/each}
		</div>
		<label class="field">Notes<textarea name="notes" rows="2" bind:value={vals.notes}></textarea></label>
		<button class="btn primary block">{editing ? 'Save changes' : 'Save measurements'}</button>
	</form>
	{#if editing}
		<DeleteEntry id={editing.id} ondeleted={() => (measureOpen = false)} />
	{/if}
</Sheet>

<Sheet bind:open={copyOpen} title="Copy measurements">
	<div class="copy-ranges">
		{#each copyChoices as choice (choice.label)}
			<button
				type="button"
				class="btn block"
				disabled={!choice.entries.length || copying}
				onclick={() => copyMeasurements(choice.entries)}
			>
				<span>{choice.label}</span>
				<span class="copy-count">{choice.entries.length} {choice.entries.length === 1 ? 'entry' : 'entries'}</span>
			</button>
		{/each}
	</div>
</Sheet>

<CompareSheet bind:open={compareOpen} rows={compareRows} {lu} />

<style>
	.copy-ranges {
		display: grid;
		gap: 0.5rem;
	}
	.copy-ranges .btn {
		justify-content: space-between;
	}
	.copy-count {
		color: var(--ink-2);
		font-weight: 500;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		max-width: 100%;
		gap: 0.5rem;
	}
	.summary {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr);
		gap: 0.75rem;
		margin-bottom: 1rem;
	}
	.summary > button {
		display: grid;
		align-content: space-between;
		gap: 0.3rem;
		min-width: 0;
		min-height: 130px;
		padding: 0.9rem;
		border: 1.5px solid var(--ink);
		border-radius: var(--radius);
		background: var(--surface);
		color: inherit;
		text-align: left;
		font: inherit;
		cursor: pointer;
	}
	.summary .bf {
		background: var(--chrome);
		color: var(--ink);
		border-color: var(--chrome);
	}
	.summary .bf .eyebrow,
	.summary .bf .chg {
		color: var(--steel);
	}
	.summary strong {
		font-size: clamp(1.8rem, 8vw, 2.8rem);
		font-weight: 850;
		font-stretch: 120%;
		line-height: 1;
	}
	.summary .bf strong {
		color: var(--lime);
	}
	.summary small {
		font-size: 1rem;
		margin-left: 2px;
	}
	.chg {
		font-size: 0.8rem;
	}
	.bf-toggle {
		display: flex;
		align-items: center;
		gap: 0.55rem;
		font-size: 0.9rem;
		font-weight: 650;
		color: var(--ink);
		cursor: pointer;
	}
	.bf-toggle input {
		width: 1.15rem;
		height: 1.15rem;
		margin: 0;
		accent-color: var(--lime);
	}
	.bf-preview {
		display: grid;
		gap: 0.1rem;
		padding: 0.75rem 0.9rem;
		border-radius: var(--radius);
		background: var(--paper-2);
		transition: background-color 0.3s;
	}
	.bf-preview.ready {
		background: var(--lime);
		color: var(--on-lime);
	}
	.bf-preview.ready .eyebrow,
	.bf-preview.ready .muted {
		color: color-mix(in srgb, var(--on-lime) 70%, transparent);
	}
	.bf-preview.ready a {
		color: var(--on-lime);
	}
	.bf-preview strong {
		font-size: 2rem;
		font-weight: 850;
		font-stretch: 120%;
	}
	.bf-preview .muted {
		font-size: 0.78rem;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.6rem;
	}
	.grid .field:first-child {
		grid-column: span 3;
	}
	.bf-field :global(input) {
		border-color: var(--lime-deep) !important;
		background: color-mix(in srgb, var(--lime) 12%, var(--paper-2)) !important;
	}
	@media (max-width: 480px) {
		.summary {
			grid-template-columns: 1fr 1fr;
		}
		.summary .bf {
			grid-column: 1 / -1;
		}
		.actions {
			flex-direction: column;
			width: 100%;
		}
		.grid {
			grid-template-columns: repeat(2, 1fr);
		}
		.grid .field:first-child {
			grid-column: span 2;
		}
	}
</style>
