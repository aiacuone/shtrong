<script lang="ts">
	import {
		isCaloriesOnly,
		isWeightOnly,
		MEASUREMENT_FIELDS,
		signedDelta,
		type MeasurementKey
	} from '$lib/measurements';
	import { cmToDisplay, kgToDisplay, type LengthUnit, type WeightUnit } from '$lib/units';
	import type { Entry } from './types';

	let {
		entries,
		wu,
		lu,
		onopen
	}: {
		/** Oldest first; shown newest first. */
		entries: Entry[];
		wu: WeightUnit;
		lu: LengthUnit;
		onopen: (entry: Entry) => void;
	} = $props();

	const newest = $derived([...entries].reverse());

	/** Change since the last entry that has this value. */
	function delta(key: MeasurementKey | 'weightKg' | 'bodyFatPct' | 'calories', e: Entry) {
		const idx = entries.indexOf(e);
		const prev = entries
			.slice(0, idx)
			.reverse()
			.find((x) => x[key] != null);
		if (prev == null || e[key] == null) return null;
		return (e[key] as number) - (prev[key] as number);
	}
</script>

<ul class="entries">
	{#each newest as e (e.id)}
		<li>
			<button type="button" class="entry" onclick={() => onopen(e)}>
				<div class="entry-head">
					<strong
						>{new Date(e.measuredOn + 'T00:00').toLocaleDateString(undefined, {
							weekday: 'short',
							day: 'numeric',
							month: 'short',
							year: 'numeric'
						})}</strong
					>
					{#if isWeightOnly(e)}
						<span class="tag">Weight</span>
					{:else if isCaloriesOnly(e)}
						<span class="tag">Calories</span>
					{:else if e.bodyFatPct != null}
						<span class="pill num"
							>{e.bodyFatPct}% <em>{signedDelta(delta('bodyFatPct', e), (n) => n.toFixed(1))}</em></span
						>
					{:else}
						<span class="tag">Measure</span>
					{/if}
				</div>
				<dl>
					{#if e.weightKg != null}
						<div>
							<dt>Weight</dt>
							<dd class="num">
								{kgToDisplay(e.weightKg, wu)}
								{wu}
								<em>{signedDelta(delta('weightKg', e), (n) => kgToDisplay(n, wu))}</em>
							</dd>
						</div>
					{/if}
					{#if e.calories != null}
						<div>
							<dt>Calories</dt>
							<dd class="num">
								{e.calories.toLocaleString()}
								kcal
								<em>{signedDelta(delta('calories', e), (n) => Math.round(n).toLocaleString())}</em>
							</dd>
						</div>
					{/if}
					{#each MEASUREMENT_FIELDS as f (f.key)}
						{#if e[f.key] != null}
							<div>
								<dt>{f.label}</dt>
								<dd class="num">
									{cmToDisplay(e[f.key], lu)}
									{lu}
									<em>{signedDelta(delta(f.key, e), (n) => cmToDisplay(n, lu))}</em>
								</dd>
							</div>
						{/if}
					{/each}
				</dl>
				{#if e.notes}<p class="muted note">{e.notes}</p>{/if}
			</button>
		</li>
	{/each}
</ul>

<style>
	.entries {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.6rem;
	}
	.entry {
		display: block;
		width: 100%;
		padding: 0.8rem 0.9rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		text-align: left;
		font: inherit;
		cursor: pointer;
	}
	.entry:hover {
		border-color: var(--ink);
	}
	.entry-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 0.4rem;
	}
	.pill {
		padding: 0.1rem 0.55rem;
		border-radius: 999px;
		background: var(--lime);
		color: var(--on-lime);
		font-weight: 800;
		font-size: 0.85rem;
	}
	.tag {
		padding: 0.1rem 0.55rem;
		border-radius: 999px;
		background: var(--paper-2);
		font-size: 0.75rem;
		font-weight: 750;
		letter-spacing: 0.04em;
		text-transform: uppercase;
		color: var(--steel);
	}
	dl {
		display: flex;
		flex-wrap: wrap;
		gap: 0.35rem 1.35rem;
		margin: 0;
	}
	dl div {
		display: flex;
		align-items: baseline;
		gap: 0.4rem;
		font-size: 0.88rem;
	}
	dt {
		color: var(--steel);
	}
	dd {
		display: inline-flex;
		align-items: baseline;
		gap: 0.28rem;
		margin: 0;
		font-weight: 700;
	}
	em {
		font-style: normal;
		font-size: 0.75rem;
		font-weight: 650;
		color: var(--steel);
	}
	.note {
		margin-top: 0.4rem;
		font-size: 0.85rem;
	}
</style>
