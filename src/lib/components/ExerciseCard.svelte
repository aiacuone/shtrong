<script lang="ts">
	import { tick } from 'svelte';
	import { setSummary } from '$lib/format';
	import { HIT_METHODS, hitMethod } from '$lib/hit';
	import { composeRepRange, parseRepRange } from '$lib/rep-range';
	import type { SetView, WorkoutExerciseState } from '$lib/types';
	import type { WeightUnit } from '$lib/units';
	import type { WorkoutSession } from '$lib/workout/session.svelte';
	import { SetRows } from './exercise-card/set-rows.svelte';
	import SetRow from './exercise-card/SetRow.svelte';
	import SetupSheet from './exercise-card/SetupSheet.svelte';
	import HitBlock from './HitBlock.svelte';
	import Icon from './Icon.svelte';
	import NotePoints from './NotePoints.svelte';
	import RestTimer from './RestTimer.svelte';
	import SessionNote from './SessionNote.svelte';
	import Sheet from './Sheet.svelte';

	let {
		we,
		unit,
		exercises,
		session,
		restEndsAt,
		restTotal,
		offsetMs,
		idleSec,
		onhistory,
		onmenu,
		onhit,
		onrest,
		arranging = false,
		canUp = false,
		canDown = false,
		onmove
	}: {
		we: WorkoutExerciseState;
		unit: WeightUnit;
		exercises: { id: string; name: string }[];
		session: WorkoutSession;
		restEndsAt: string | null;
		restTotal: number | null;
		offsetMs: number;
		idleSec: number;
		onhistory: () => void;
		onmenu: () => void;
		onhit: () => void;
		onrest: () => void;
		arranging?: boolean;
		canUp?: boolean;
		canDown?: boolean;
		onmove?: (dir: 'up' | 'down') => void;
	} = $props();

	let addOpen = $state(false);
	let repMinInput: HTMLInputElement | undefined = $state();
	let repMaxInput: HTMLInputElement | undefined = $state();
	let confirmSetId = $state<string | null>(null);
	const confirmSet = $derived(we.sets.find((x) => x.id === confirmSetId) ?? null);
	const confirmIndex = $derived(confirmSet ? we.sets.indexOf(confirmSet) : -1);

	function deleteConfirmed() {
		if (!confirmSet) return;
		session.send({ op: 'removeSet', setId: confirmSet.id });
		rows.openSwipe = null;
		confirmSetId = null;
	}

	let permanentOpen = $state(false);
	let sessionOpen = $state(false);
	let setupSheet: SetupSheet | undefined = $state();
	const setupTags = $derived(
		[
			{ label: 'Height', value: we.cableHeight },
			{ label: 'Seat', value: we.seatHeight },
			{ label: 'Support', value: we.support }
		].filter((t): t is { label: string; value: string } => !!t.value)
	);

	/** Which set row is swiped open, missing reps, or showing its rating. */
	const rows = new SetRows();

	const labels = $derived.by(() => {
		let n = 0;
		return we.sets.map((s) => (s.type === 'warmup' ? 'W' : String(++n)));
	});
	const notesVisible = $derived(!!we.exerciseNotes || !!we.notes);
	const showPermanent = $derived(!!we.exerciseNotes);
	const showSession = $derived(!!we.notes);
	const canAddHit = $derived(we.hits.length < HIT_METHODS.length);
	const repParts = $derived(parseRepRange(we.repRange));
	const hitColor = $derived(we.hits[0] ? hitMethod(we.hits[0].methodKey).color : null);

	function updateSet(set: SetView, patch: Partial<SetView>) {
		Object.assign(set, patch);
		session.send({ op: 'updateSet', setId: set.id, patch });
	}

	function commitRepRange() {
		const repRange = composeRepRange(repMinInput?.value ?? '', repMaxInput?.value ?? '');
		if (repRange === we.repRange) return;
		updateExercise({ repRange });
	}

	function updateExercise(patch: Partial<WorkoutExerciseState>) {
		Object.assign(we, patch);
		if ('exerciseNotes' in patch) {
			for (const other of session.state.exercises) {
				if (other.exerciseId === we.exerciseId) other.exerciseNotes = patch.exerciseNotes ?? null;
			}
		}
		session.send({ op: 'updateExercise', weId: we.id, patch });
	}

	async function addDetail(kind: 'permanent' | 'session') {
		addOpen = false;
		if (kind === 'permanent') permanentOpen = true;
		else sessionOpen = true;
		await tick();
	}
</script>

<svelte:window onpointerdown={rows.closeOutside} />

<article class="card" class:hit={hitColor != null} style:--c={hitColor}>
	<header>
		<button type="button" class="title" onclick={onhistory}>
			<span class="name">{we.name}</span>
			<span class="chart-ic" aria-hidden="true"><Icon name="chart" size={16} /></span>
		</button>
		<button type="button" class="icon-btn" aria-label="Exercise options" onclick={onmenu}><Icon name="more" /></button>
	</header>
	{#if arranging}
		<div class="move">
			<button type="button" class="btn sm" disabled={!canUp} onclick={() => onmove?.('up')}>
				<Icon name="up" size={16} />Up
			</button>
			<button type="button" class="btn sm" disabled={!canDown} onclick={() => onmove?.('down')}>
				<Icon name="down" size={16} />Down
			</button>
		</div>
	{/if}

	<div class="extras">
		<span>Reps</span>
		<input
			bind:this={repMinInput}
			type="text"
			inputmode="numeric"
			autocomplete="off"
			aria-label="Minimum reps"
			placeholder="8"
			value={repParts.min}
			onchange={commitRepRange}
			onblur={commitRepRange}
		/>
		<span aria-hidden="true">–</span>
		<input
			bind:this={repMaxInput}
			type="text"
			inputmode="numeric"
			autocomplete="off"
			aria-label="Maximum reps"
			placeholder="12"
			value={repParts.max}
			onchange={commitRepRange}
			onblur={commitRepRange}
		/>
	</div>

	<RestTimer endsAt={restEndsAt} total={restTotal} {offsetMs} {idleSec} onedit={onrest} />

	{#if we.previous?.notes}
		<div class="last-note">
			<span class="eyebrow">Last time</span>
			<NotePoints notes={we.previous.notes} />
		</div>
	{/if}

	<div class="sets" role="list" aria-label="{we.name} sets">
		{#each we.sets as set, i (set.id)}
			<SetRow
				{set}
				label={labels[i]}
				prev={we.previous?.sets[i] ?? null}
				{unit}
				{rows}
				onupdate={(patch) => updateSet(set, patch)}
				ondelete={() => (confirmSetId = set.id)}
			/>
		{/each}
	</div>

	{#each we.hits as hit (hit.id)}
		<HitBlock
			{hit}
			prev={we.previous?.hits.find((h) => h.methodKey === hit.methodKey) ?? null}
			{unit}
			{exercises}
			{session}
		/>
	{/each}

	<div class="notes" class:open={notesVisible}>
		<SessionNote
			bind:open={permanentOpen}
			value={we.exerciseNotes}
			sticky
			exercise={we.name}
			label="Sticky note"
			placeholder="Form cues, setup, keep forever…"
			onchange={(exerciseNotes) => updateExercise({ exerciseNotes })}
		/>
		<SessionNote
			bind:open={sessionOpen}
			value={we.notes}
			exercise={we.name}
			label="Note"
			placeholder="Changes for next time…"
			onchange={(notes) => updateExercise({ notes })}
		/>
	</div>

	<footer>
		<div class="tools">
			{#each setupTags as t (t.label)}
				<button type="button" class="tag" aria-label="Edit setup: {t.label} {t.value}" onclick={() => setupSheet?.show()}>
					<span>{t.label}</span><b>{t.value}</b>
				</button>
			{/each}
		</div>
		<div class="foot-btns">
			<button type="button" class="icon-sq" aria-label="Setup: cable height, seat, support" onclick={() => setupSheet?.show()}>
				<Icon name="sliders" size={18} />
			</button>
			<button type="button" class="icon-sq" aria-label="Add" aria-haspopup="dialog" onclick={() => (addOpen = true)}>
				<Icon name="plus" size={18} />
			</button>
		</div>
	</footer>
</article>

<Sheet
	open={confirmSet != null}
	title="Delete set {confirmIndex + 1}?"
	onclose={() => (confirmSetId = null)}
>
	{#if confirmSet}
		<p class="confirm-text">
			{setSummary(confirmSet, unit)} will be removed from {we.name}. You can't undo this.
		</p>
	{/if}
	{#snippet footer()}
		<div class="confirm-actions">
			<button type="button" class="btn block" onclick={() => (confirmSetId = null)}>Cancel</button>
			<button type="button" class="btn danger block" onclick={deleteConfirmed}>Delete set</button>
		</div>
	{/snippet}
</Sheet>

<SetupSheet bind:this={setupSheet} {we} onsave={updateExercise} />

<Sheet bind:open={addOpen} title={we.name}>
	<div class="stack">
		<button
			type="button"
			class="btn block"
			onclick={() => {
				addOpen = false;
				session.send({ op: 'addSet', weId: we.id });
			}}><Icon name="plus" size={20} />Add set</button
		>
		{#if canAddHit}
			<button
				type="button"
				class="btn block"
				onclick={() => {
					addOpen = false;
					onhit();
				}}><Icon name="bolt" size={20} />Add HIT method</button
			>
		{/if}
		{#if !showPermanent}
			<button type="button" class="btn block" onclick={() => addDetail('permanent')}><Icon name="pin" size={20} />Add sticky note</button>
		{/if}
		{#if !showSession}
			<button type="button" class="btn block" onclick={() => addDetail('session')}><Icon name="pencil" size={20} />Add note</button>
		{/if}
	</div>
</Sheet>

<style>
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
	header {
		display: flex;
		align-items: start;
		gap: 0.5rem;
	}
	.move {
		display: flex;
		gap: 0.4rem;
		margin-top: 0.65rem;
	}
	.move .btn {
		flex: 1;
	}
	.move .btn:disabled {
		opacity: 0.4;
	}
	.title {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		padding: 0;
		border: 0;
		background: none;
		text-align: left;
		font: inherit;
		cursor: pointer;
	}
	.name {
		font-size: 1.12rem;
		font-weight: 850;
		font-stretch: 112%;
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
	.sets {
		display: grid;
		gap: 0.05rem;
	}
	.confirm-text {
		margin: 0;
		color: var(--ink-2);
	}
	.confirm-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0.35rem 0.6rem;
		margin-top: 0.4rem;
		padding-top: 0.35rem;
		border-top: 1px dashed var(--line);
	}
	.tools {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.15rem 0.35rem;
		min-width: 0;
	}
	.tag {
		display: inline-flex;
		align-items: baseline;
		gap: 0.3rem;
		min-height: 1.5rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		cursor: pointer;
	}
	.tag span {
		font-size: 0.66rem;
		font-weight: 750;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--steel);
	}
	.tag b {
		font-size: 0.88rem;
		font-weight: 700;
	}
	.foot-btns {
		display: flex;
		gap: 0.4rem;
	}
	.icon-sq {
		display: inline-grid;
		place-items: center;
		width: 2.4rem;
		height: 2.4rem;
		padding: 0;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-2);
		cursor: pointer;
	}
	.icon-sq:hover {
		color: var(--ink);
		background: var(--paper-2);
	}
	.last-note {
		margin: 0.55rem 0 0;
		padding: 0.45rem 0.55rem;
		border-radius: var(--radius-sm);
		background: var(--paper-2);
		font-size: 0.85rem;
		color: var(--ink-2);
		line-height: 1.35;
	}
	.last-note .eyebrow {
		display: block;
		margin-bottom: 0.15rem;
	}
	.notes {
		display: grid;
		gap: 0.45rem;
	}
	.notes.open {
		margin-top: 0.65rem;
	}
	.stack :global(.btn.block) {
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: 0.75rem;
		padding-left: 1rem;
	}
</style>
