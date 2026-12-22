<script lang="ts">
	import { enhance } from '$app/forms';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import { parseRepRange } from '$lib/rep-range';
	import { selectAll } from '$lib/select-all';
	import type { PickableExercise, RoutineItem } from './types';

	let { items, exercises }: { items: RoutineItem[]; exercises: PickableExercise[] } = $props();

	let variantFor = $state<string | null>(null);
	let pickingVariant = $state(false);
	let variantExercise = $state<{ id: string; name: string } | null>(null);
	let varMin = $state('');
	let varMax = $state('');
	const variantItem = $derived(items.find((it) => it.id === variantFor) ?? null);

	/** Open the sheet for one exercise of the routine. */
	export function show(item: RoutineItem) {
		const parts = parseRepRange(item.variantRepRange ?? item.repRange);
		variantExercise = item.variantExerciseId
			? { id: item.variantExerciseId, name: item.variantName ?? '' }
			: null;
		varMin = parts.min;
		varMax = parts.max;
		variantFor = item.id;
	}

	function closeVariant() {
		variantFor = null;
		pickingVariant = false;
	}
</script>

<Sheet open={!!variantItem} title="Variation · {variantItem?.name ?? ''}" onclose={closeVariant}>
	{#if variantItem}
		<form
			method="POST"
			action="?/setVariant"
			class="variant-form"
			use:enhance={() =>
				async ({ result, update }) => {
					await update({ reset: false, invalidateAll: true });
					if (result.type === 'success') closeVariant();
				}}
		>
			<input type="hidden" name="itemId" value={variantItem.id} />
			<input type="hidden" name="exerciseId" value={variantExercise?.id ?? ''} />
			<span class="v-eyebrow">Main exercise</span>
			<div class="v-box">
				{variantItem.name}
				<span class="muted">· {variantItem.repRange ?? 'no reps set'}</span>
			</div>
			<span class="v-eyebrow">Variation exercise</span>
			<button type="button" class="v-box v-pick" onclick={() => (pickingVariant = true)}>
				<span>{variantExercise?.name ?? 'Choose an exercise'}</span>
				<span class="v-change">{variantExercise ? 'Change' : 'Choose'}</span>
			</button>
			<span class="v-eyebrow">Reps</span>
			<div class="v-reps-in">
				<input
					name="repMin"
					inputmode="numeric"
					autocomplete="off"
					aria-label="Minimum reps"
					placeholder="8"
					bind:value={varMin}
					onfocus={selectAll}
				/>
				<span aria-hidden="true">–</span>
				<input
					name="repMax"
					inputmode="numeric"
					autocomplete="off"
					aria-label="Maximum reps"
					placeholder="12"
					bind:value={varMax}
					onfocus={selectAll}
				/>
			</div>
			<div class="v-actions">
				{#if variantItem.variantExerciseId}
					<button
						type="submit"
						class="btn danger block"
						formaction="?/removeVariant"
						formnovalidate
					>
						Remove variation
					</button>
				{/if}
				<button type="submit" class="btn primary block" disabled={!variantExercise}>Save</button>
			</div>
		</form>
	{/if}
</Sheet>

<Sheet bind:open={pickingVariant} title="Variation exercise">
	<ExercisePicker
		{exercises}
		exclude={variantItem ? [variantItem.exerciseId] : []}
		onpick={(ex) => {
			variantExercise = { id: ex.id, name: ex.name };
			pickingVariant = false;
		}}
	/>
</Sheet>

<style>
	.variant-form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.7rem;
	}
	.v-eyebrow {
		color: var(--steel);
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.v-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.6rem 0.7rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--paper-2);
		color: var(--ink);
		font: inherit;
		font-weight: 600;
		text-align: left;
	}
	.v-pick {
		width: 100%;
		border-color: var(--accent);
		cursor: pointer;
	}
	.v-change {
		color: var(--accent);
		font-size: 0.8rem;
	}
	.v-reps-in {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.v-reps-in input {
		flex: 1;
		min-width: 0;
		padding: 0.6rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--paper-2);
		color: var(--ink);
		font: inherit;
		font-size: 1rem;
		font-weight: 700;
		text-align: center;
	}
	.v-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	.v-actions:has(> :only-child) {
		grid-template-columns: 1fr;
	}
</style>
