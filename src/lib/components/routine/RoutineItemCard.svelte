<script lang="ts">
	import { enhance } from '$app/forms';
	import { tick } from 'svelte';
	import ExerciseSetup from '$lib/components/ExerciseSetup.svelte';
	import HistorySessionNote from '$lib/components/HistorySessionNote.svelte';
	import HitBadge from '$lib/components/HitBadge.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import { ratingColor } from '$lib/format';
	import { HIT_METHODS, hitMethod } from '$lib/hit';
	import { parseRepRange } from '$lib/rep-range';
	import { selectAll } from '$lib/select-all';
	import type { ExerciseSetupFields } from '$lib/types';
	import { kgToDisplay, type WeightUnit } from '$lib/units';
	import { saveQuietly } from './save';
	import type { LastSet, RoutineItem } from './types';

	let {
		item,
		routineId,
		unit,
		last,
		methods,
		note,
		openHit = $bindable(),
		onmenu,
		onvariant,
		onhit,
		onremovehit,
		onsetup,
		onnote
	}: {
		item: RoutineItem;
		routineId: string;
		unit: WeightUnit;
		/** What each working set was last time. */
		last: LastSet[];
		/** HIT method keys on this exercise, including unsaved changes. */
		methods: string[];
		/** The exercise's sticky note. */
		note: string | null;
		/** The one HIT menu open on the page, as `itemId:methodKey`. */
		openHit: string | null;
		onmenu: () => void;
		onvariant: () => void;
		/** Pick a HIT method: to add, or to replace the one given. */
		onhit: (replace: string | null) => void;
		onremovehit: (methodKey: string) => void;
		onsetup: (patch: Partial<ExerciseSetupFields>) => void;
		onnote: (notes: string | null) => void;
	} = $props();

	let form: HTMLFormElement | undefined = $state();
	let noteOpen = $state(false);
	// Unsaved edits; until there are any, show what is stored.
	let countDraft = $state<number | null>(null);
	let weightDraft = $state<string | null>(null);

	const count = $derived(countDraft ?? item.targetSets);
	const weight = $derived(weightDraft ?? kgToDisplay(item.targetWeightKg, unit));
	const reps = $derived(parseRepRange(item.repRange));
	const hitColor = $derived(methods[0] ? hitMethod(methods[0]).color : null);

	// Grey hint for a blank weight: what this set was last time (or the last working weight).
	function lastSet(n: number) {
		return last[n] ?? last.at(-1) ?? null;
	}
	function weightHint(n: number) {
		const kg = lastSet(n)?.kg ?? null;
		return kg == null ? '–' : String(kgToDisplay(kg, unit));
	}
	// Last time's "75 kg × 8" for this exact set, if there was one.
	function lastText(n: number) {
		const s = last[n];
		if (!s || s.kg == null) return '–';
		return `${kgToDisplay(s.kg, unit)} ${unit}${s.reps != null ? ` × ${s.reps}` : ''}`;
	}
	// Tint the hint by the rating that set got last time.
	function hintColor(n: number) {
		return ratingColor(lastSet(n)?.rating) || undefined;
	}

	async function addSet() {
		if (count >= 20) return;
		countDraft = count + 1;
		await tick();
		form?.requestSubmit();
	}

	/** Save when focus leaves the targets, not when it moves between them. */
	function saveRow(e: FocusEvent) {
		const from = e.target;
		if (!(from instanceof HTMLElement) || !from.hasAttribute('data-target')) return;
		const next = e.relatedTarget;
		if (next instanceof HTMLElement && next.dataset.targetGroup === item.id) return;
		form?.requestSubmit();
	}
</script>

<article class="card" class:hit={hitColor != null} style:--c={hitColor} onfocusout={saveRow}>
	<header>
		<a class="title-link" href="/exercises/{item.exerciseId}?from=/routines/{routineId}">
			<span class="ex-name">{item.name}</span>
			<span class="chart-ic"><Icon name="chart" size={16} /></span>
		</a>
		<button type="button" class="icon-btn" aria-label="Exercise options" onclick={onmenu}>
			<Icon name="more" />
		</button>
	</header>

	<form bind:this={form} id="rt-{item.id}" method="POST" action="?/updateItem" use:enhance={saveQuietly} hidden>
		<input type="hidden" name="itemId" value={item.id} />
		<input type="hidden" name="targetSets" value={count} />
		<input type="hidden" name="targetWeight" value={weight} />
	</form>

	<div class="extras">
		<span>Reps</span>
		<input
			form="rt-{item.id}"
			name="repMin"
			type="text"
			inputmode="numeric"
			autocomplete="off"
			aria-label="Minimum reps"
			placeholder="8"
			data-select-all
			data-target
			data-target-group={item.id}
			value={reps.min}
			onfocus={selectAll}
			onpointerup={selectAll}
		/>
		<span aria-hidden="true">–</span>
		<input
			form="rt-{item.id}"
			name="repMax"
			type="text"
			inputmode="numeric"
			autocomplete="off"
			aria-label="Maximum reps"
			placeholder="12"
			data-select-all
			data-target
			data-target-group={item.id}
			value={reps.max}
			onfocus={selectAll}
			onpointerup={selectAll}
		/>
	</div>

	{#if item.variantExerciseId}
		<button type="button" class="variant-row" onclick={onvariant}>
			<Icon name="reps" size={14} />
			<span class="v-label">Variation</span>
			<span class="v-name">{item.variantName}</span>
			<span class="v-reps">{item.variantRepRange ?? item.repRange ?? ''}</span>
		</button>
	{/if}

	<div class="sets" role="list" aria-label="{item.name} sets">
		<div class="srow shead" aria-hidden="true">
			<span>Set</span>
			<span class="r">{unit}</span>
			<span></span>
			<span></span>
			<span>Reps</span>
			<span class="r">Last time</span>
		</div>
		{#each Array(count) as _, n (n)}
			<div class="srow" role="listitem">
				<span class="idx">{n + 1}</span>
				<input
					class="input num"
					inputmode="decimal"
					autocomplete="off"
					aria-label="Weight in {unit}"
					placeholder={weightHint(n)}
					style:--hint={hintColor(n)}
					data-select-all
					data-target
					data-target-group={item.id}
					value={weight}
					oninput={(e) => (weightDraft = e.currentTarget.value)}
					onfocus={selectAll}
					onpointerup={selectAll}
				/>
				<span class="unit">{unit}</span>
				<span class="times" aria-hidden="true">×</span>
				<span class="reps num">{reps.min || '8'}–{reps.max || '12'}</span>
				<span class="last num" style:color={hintColor(n) ?? 'var(--steel)'}>{lastText(n)}</span>
			</div>
		{/each}
	</div>

	{#if methods.length}
		<div class="hits">
			{#each methods as key (key)}
				{@const menuId = `${item.id}:${key}`}
				{@const menuOpen = openHit === menuId}
				<div class="hit-chip" data-hit-menu>
					<button
						type="button"
						class="hit-badge"
						aria-label="{hitMethod(key).name} options"
						aria-expanded={menuOpen}
						aria-haspopup="menu"
						onclick={() => (openHit = menuOpen ? null : menuId)}
					>
						<HitBadge method={key} full />
					</button>
					{#if menuOpen}
						<div class="hit-menu" role="menu">
							<button
								type="button"
								role="menuitem"
								onclick={() => {
									openHit = null;
									onhit(key);
								}}
							>
								Change
							</button>
							<button
								type="button"
								role="menuitem"
								class="remove"
								onclick={() => {
									openHit = null;
									onremovehit(key);
								}}
							>
								Remove
							</button>
						</div>
					{/if}
				</div>
			{/each}
		</div>
	{/if}

	<HistorySessionNote
		hideButton
		open={noteOpen}
		value={note}
		sticky
		label="Sticky note"
		placeholder="Form cues, setup, keep forever…"
		onchange={(notes) => {
			if (!notes) noteOpen = false;
			onnote(notes);
		}}
	/>

	<footer>
		<ExerciseSetup
			cableHeight={item.cableHeight}
			seatHeight={item.seatHeight}
			support={item.support}
			onchange={onsetup}
			onaddset={addSet}
			onvariant={!item.variantExerciseId ? onvariant : undefined}
			onhit={methods.length < HIT_METHODS.length ? () => onhit(null) : undefined}
			onnote={!note && !noteOpen ? () => (noteOpen = true) : undefined}
		/>
	</footer>
</article>

<style>
	/* Exercise card: the same look as the live workout (ExerciseCard.svelte). */
	.card {
		padding: 0.6rem 0.7rem 0.45rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.card.hit {
		border-color: color-mix(in srgb, var(--c) 28%, var(--line-strong));
		background: color-mix(in srgb, var(--c) 6%, var(--surface));
	}
	.card > header {
		display: flex;
		align-items: start;
		gap: 0.5rem;
	}
	.title-link {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		text-decoration: none;
	}
	.ex-name {
		font-size: 1.12rem;
		font-weight: 850;
		font-stretch: 112%;
		line-height: 1.2;
		color: var(--link);
		text-decoration: underline;
		text-decoration-thickness: 1.5px;
		text-underline-offset: 3px;
		text-decoration-color: color-mix(in srgb, var(--link) 40%, transparent);
	}
	.chart-ic {
		display: inline-flex;
		margin-top: 0.15rem;
		color: var(--link);
	}
	.extras {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		margin-top: 0.15rem;
		font-size: 0.8rem;
		color: var(--steel);
	}
	.extras input {
		width: 1.8rem;
		padding: 0;
		border: 0;
		border-bottom: 1px solid transparent;
		border-radius: 0;
		background: transparent;
		color: var(--ink-2);
		font: inherit;
		font-weight: 700;
		text-align: center;
	}
	.extras input:focus {
		border-bottom-color: var(--lime);
		outline: none;
	}
	.variant-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		margin-top: 0.4rem;
		padding: 0.4rem 0.6rem;
		border: 1px dashed var(--line-strong);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-2);
		font: inherit;
		font-size: 0.8rem;
		text-align: left;
		cursor: pointer;
	}
	.variant-row .v-label {
		color: var(--steel);
		font-weight: 600;
	}
	.variant-row .v-name {
		flex: 1;
		min-width: 0;
		color: var(--ink);
		font-weight: 700;
	}
	.variant-row .v-reps {
		font-weight: 700;
		white-space: nowrap;
	}
	.sets {
		display: grid;
		gap: 0.1rem;
		margin-top: 0.35rem;
	}
	.srow {
		display: grid;
		grid-template-columns: 1.6rem 4.2rem 1.6rem 1.2rem 3.2rem 1fr;
		align-items: center;
		min-height: 34px;
	}
	.shead {
		min-height: 0;
		font-size: 0.62rem;
		font-weight: 800;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--steel);
	}
	.shead .r {
		text-align: right;
		padding-right: 0.35rem;
	}
	.last {
		font-size: 0.75rem;
		text-align: right;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.idx {
		font-weight: 850;
		color: var(--steel);
	}
	.srow .input {
		min-height: 32px;
		padding: 0.1rem 0.35rem 0.1rem 0;
		text-align: right;
		font-weight: 800;
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}
	.srow .input:focus {
		border-color: var(--lime);
		box-shadow: none;
	}
	.srow .input::placeholder {
		color: var(--hint, var(--steel));
		opacity: 1;
	}
	.unit,
	.times {
		font-size: 0.78rem;
		color: var(--steel);
	}
	.reps {
		font-weight: 700;
		color: var(--ink-2);
	}
	.card > footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem 0.6rem;
		margin-top: 0.4rem;
		padding-top: 0.35rem;
		border-top: 1px dashed var(--line);
	}
	.hits {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.5rem;
	}
	.hit-chip {
		position: relative;
	}
	.hit-badge {
		padding: 0;
		border: 0;
		border-radius: 4px;
		background: none;
		cursor: pointer;
	}
	.hit-badge:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.hit-menu {
		position: absolute;
		left: 0;
		bottom: calc(100% + 0.25rem);
		z-index: 5;
		display: grid;
		min-width: 10.5rem;
		padding: 0.25rem;
		border: 1.5px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.hit-menu button {
		padding: 0.45rem 0.6rem;
		border: 0;
		border-radius: calc(var(--radius-sm) - 2px);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 0.88rem;
		font-weight: 650;
		text-align: left;
		cursor: pointer;
	}
	.hit-menu button:hover {
		background: var(--paper-2);
	}
	.hit-menu button.remove {
		color: var(--danger);
	}
</style>
