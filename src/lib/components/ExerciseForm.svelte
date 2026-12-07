<script lang="ts">
	import NotePointsField from './NotePointsField.svelte';
	import { formatDuration } from '$lib/units';
	type Values = {
		name?: string;
		muscleGroup?: string;
		equipment?: string;
		restSec?: number | null;
		notes?: string | null;
	};

	let {
		values = {},
		muscleGroups,
		equipment
	}: { values?: Values; muscleGroups: string[]; equipment: string[] } = $props();

	const PRESETS = [30, 45, 60, 90, 120, 180];
	// A new exercise starts on 3:00; an existing one keeps its own value (null = the default).
	// svelte-ignore state_referenced_locally
	let rest = $state<number | null>(values.restSec === undefined ? 180 : values.restSec);
	let custom = $state('');

	function setCustom(v: string) {
		custom = v;
		const n = Number(v.replace(',', '.'));
		if (v.trim() !== '' && Number.isFinite(n) && n >= 0) rest = Math.min(900, Math.round(n * 60));
	}
</script>

<div class="stack">
	<label class="field">
		Name
		<input name="name" required maxlength="80" value={values.name ?? ''} />
	</label>
	<div class="two">
		<label class="field">
			Muscle group
			<select name="muscleGroup" required value={values.muscleGroup ?? ''}>
				<option value="" disabled>Select…</option>
				{#each muscleGroups as g (g)}<option>{g}</option>{/each}
			</select>
		</label>
		<label class="field">
			Equipment
			<select name="equipment" required value={values.equipment ?? ''}>
				<option value="" disabled>Select…</option>
				{#each equipment as e (e)}<option>{e}</option>{/each}
			</select>
		</label>
	</div>
	<div class="group" role="group" aria-label="Rest timer">
		<span class="lbl">Rest timer</span>
		<input type="hidden" name="restSec" value={rest ?? ''} />
		<div class="presets">
			<button type="button" class="chip" class:on={rest == null} aria-pressed={rest == null} onclick={() => ((rest = null), (custom = ''))}>Default</button>
			{#each PRESETS as s (s)}
				<button type="button" class="chip" class:on={rest === s} aria-pressed={rest === s} onclick={() => ((rest = s), (custom = ''))}>{formatDuration(s)}</button>
			{/each}
		</div>
		<label class="field custom">
			Custom (minutes, e.g. 1.5)
			<input inputmode="decimal" autocomplete="off" placeholder={rest != null && !PRESETS.includes(rest) ? String(rest / 60) : ''} value={custom} oninput={(e) => setCustom(e.currentTarget.value)} />
		</label>
	</div>
	<NotePointsField name="notes" value={values.notes ?? null} />
</div>

<style>
	.group {
		display: grid;
		gap: 0.4rem;
	}
	.lbl {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--ink-2);
	}
	.presets {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}
	.chip {
		min-height: 40px;
		padding: 0 0.85rem;
		border: 1.5px solid var(--line-strong);
		border-radius: 999px;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
	.chip.on {
		border-color: var(--link);
		background: color-mix(in srgb, var(--link) 18%, transparent);
		color: var(--link);
	}
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.75rem;
	}
</style>
