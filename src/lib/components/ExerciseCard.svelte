<script lang="ts">
	import { toast } from '$lib/toast.svelte';
	import { tick } from 'svelte';
		import { setSummary } from '$lib/format';
	import { HIT_METHODS, hitMethod } from '$lib/hit';
	import { composeRepRange, parseRepRange } from '$lib/rep-range';
	import type { SetType, SetView, WorkoutExerciseState } from '$lib/types';
	import { selectAll } from '$lib/select-all';
	import { displayToKg, kgToDisplay, parseCount, type WeightUnit } from '$lib/units';
	import type { WorkoutSession } from '$lib/workout/session.svelte';
	import HitBlock from './HitBlock.svelte';
	import Icon from './Icon.svelte';
	import Rating from './Rating.svelte';
	import { RATINGS, ratingColor, ratingLabel } from '$lib/format';
	import Sheet from './Sheet.svelte';
	import RestTimer from './RestTimer.svelte';
	import NotePoints from './NotePoints.svelte';
	import SessionNote from './SessionNote.svelte';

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

	let shake = $state<string | null>(null);
	let needReps = $state<string | null>(null);
	let needTimer: ReturnType<typeof setTimeout> | undefined;
	let addOpen = $state(false);
	let cableInput: HTMLInputElement | undefined = $state();
	let seatInput: HTMLInputElement | undefined = $state();
	let supportInput: HTMLInputElement | undefined = $state();
	let repMinInput: HTMLInputElement | undefined = $state();
	let repMaxInput: HTMLInputElement | undefined = $state();
	let confirmSetId = $state<string | null>(null);
	const confirmSet = $derived(we.sets.find((x) => x.id === confirmSetId) ?? null);
	const confirmIndex = $derived(confirmSet ? we.sets.indexOf(confirmSet) : -1);
	const SWIPE_W = 84;
	let openSwipeId = $state<string | null>(null);
	let dragId = $state<string | null>(null);
	let dragDx = $state(0);
	let swipeOrigin: { x: number; y: number; base: number; active: boolean } | null = null;
	function swipeX(id: string) {
		return dragId === id ? dragDx : openSwipeId === id ? -SWIPE_W : 0;
	}
	function swipeStart(e: PointerEvent, id: string) {
		if (e.pointerType === 'mouse') return;
		// A tap on the tick must never turn into a swipe.
		if (e.target instanceof Element && e.target.closest('.check')) {
			swipeOrigin = null;
			return;
		}
		swipeOrigin = { x: e.clientX, y: e.clientY, base: openSwipeId === id ? -SWIPE_W : 0, active: false };
		if (openSwipeId && openSwipeId !== id) openSwipeId = null;
	}
	function swipeMove(e: PointerEvent, id: string) {
		if (!swipeOrigin) return;
		const dx = e.clientX - swipeOrigin.x;
		const dy = e.clientY - swipeOrigin.y;
		if (!swipeOrigin.active) {
			if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
			swipeOrigin.active = true;
			dragId = id;
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		}
		dragDx = Math.max(-SWIPE_W, Math.min(0, swipeOrigin.base + dx));
	}
	let swallowClick = false;
	function closeSwipeOutside(e: PointerEvent) {
		if (openSwipeId && !(e.target instanceof Element && e.target.closest('.swipe.moved'))) openSwipeId = null;
	}
	function swipeEnd(id: string) {
		swallowClick = !!swipeOrigin?.active;
		if (swallowClick) setTimeout(() => (swallowClick = false), 0);
		if (swipeOrigin?.active && dragId === id) openSwipeId = dragDx < -SWIPE_W / 2 ? id : null;
		dragId = null;
		swipeOrigin = null;
	}
	function deleteConfirmed() {
		if (!confirmSet) return;
		session.send({ op: 'removeSet', setId: confirmSet.id });
		openSwipeId = null;
		confirmSetId = null;
	}
	let rateSetId = $state<string | null>(null);
	const rateSet = $derived(we.sets.find((x) => x.id === rateSetId) ?? null);
	const rateIndex = $derived(rateSet ? we.sets.indexOf(rateSet) : -1);
	let permanentOpen = $state(false);
	let sessionOpen = $state(false);
	let cableOpen = $state(false);
	let seatOpen = $state(false);
	let supportOpen = $state(false);

	const NEXT_TYPE: Record<SetType, SetType> = { normal: 'warmup', warmup: 'failure', failure: 'normal' };

	const labels = $derived.by(() => {
		let n = 0;
		return we.sets.map((s) => (s.type === 'warmup' ? 'W' : String(++n)));
	});
	const notesVisible = $derived(!!we.exerciseNotes || !!we.notes);
	const showHeight = $derived(cableOpen || !!we.cableHeight);
	const showSeat = $derived(seatOpen || !!we.seatHeight);
	const showSupport = $derived(supportOpen || !!we.support);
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

	function toggle(set: SetView, i: number) {
		if (set.completed) return updateSet(set, { completed: false });
		const p = we.previous?.sets[i];
		const patch: Partial<SetView> = { completed: true };
		if (set.weightKg == null && p?.weightKg != null) patch.weightKg = p.weightKg;
		if (set.reps == null && p?.reps != null) patch.reps = p.reps;
		if ((patch.reps ?? set.reps) == null) {
			shake = set.id;
			setTimeout(() => (shake = null), 450);
			needReps = set.id;
			clearTimeout(needTimer);
			needTimer = setTimeout(() => (needReps = null), 4000);
			toast('Enter the reps to complete this set', 'error');
			return;
		}
		navigator.vibrate?.(30);
		updateSet(set, patch);
	}

	async function addDetail(kind: 'height' | 'seat' | 'support' | 'permanent' | 'session') {
		addOpen = false;
		if (kind === 'height') cableOpen = true;
		else if (kind === 'seat') seatOpen = true;
		else if (kind === 'support') supportOpen = true;
		else if (kind === 'permanent') permanentOpen = true;
		else sessionOpen = true;
		await tick();
		if (kind === 'height') cableInput?.focus();
		else if (kind === 'seat') seatInput?.focus();
		else if (kind === 'support') supportInput?.focus();
	}

	function removeLastSet() {
		const target = [...we.sets].reverse().find((s) => !s.completed) ?? we.sets.at(-1);
		if (target) confirmSetId = target.id;
	}
</script>

<svelte:window onpointerdown={closeSwipeOutside} />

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
			{@const p = we.previous?.sets[i]}
			<div class="swipe" class:moved={swipeX(set.id) < 0} role="listitem">
				<button
					type="button"
					class="del"
					style:width="{-swipeX(set.id)}px"
					tabindex={swipeX(set.id) < 0 ? 0 : -1}
					aria-label="Delete set {labels[i]}"
					onclick={() => (confirmSetId = set.id)}
				>
					<Icon name="trash" size={16} /> Delete
				</button>
			<div
				class="row"
				class:done={set.completed}
				class:shake={shake === set.id}
				class:rated={!!set.rating}
				style:--rate={ratingColor(set.rating)}
				style:transform="translateX({swipeX(set.id)}px)"
				style:transition={dragId === set.id ? 'none' : 'transform 0.2s var(--ease)'}
				onpointerdown={(e) => swipeStart(e, set.id)}
				onpointermove={(e) => swipeMove(e, set.id)}
				onpointerup={() => swipeEnd(set.id)}
				onpointercancel={() => swipeEnd(set.id)}
				onclickcapture={(e) => {
					if (openSwipeId === set.id && !swallowClick) {
						openSwipeId = null;
						e.stopPropagation();
						e.preventDefault();
					} else if (swallowClick) {
						e.stopPropagation();
						e.preventDefault();
					}
				}}
				role="presentation"
			>
				<button
					type="button"
					class="type {set.type}"
					title="Tap to change set type"
					onclick={() => updateSet(set, { type: NEXT_TYPE[set.type] })}
				>
					{set.type === 'failure' ? 'F' : labels[i]}
				</button>
				<input
					class="input num"
					inputmode="decimal"
					aria-label="Weight"
					placeholder={kgToDisplay(p?.weightKg, unit)}
					value={kgToDisplay(set.weightKg, unit)}
					onfocus={selectAll}
					onpointerup={selectAll}
					onchange={(e) => updateSet(set, { weightKg: displayToKg(e.currentTarget.value, unit) })}
				/>
				<span class="unit">{unit}</span>
				<span class="times" aria-hidden="true">×</span>
				<input
					class="input num"
					class:need={needReps === set.id}
					aria-invalid={needReps === set.id}
					inputmode="numeric"
					aria-label="Reps"
					placeholder={p?.reps?.toString() ?? ''}
					value={set.reps ?? ''}
					onfocus={selectAll}
					onpointerup={selectAll}
					oninput={() => {
						if (needReps === set.id) needReps = null;
					}}
					onchange={(e) => updateSet(set, { reps: parseCount(e.currentTarget.value) })}
				/>
				<button
					type="button"
					class="rate"
					aria-label={set.rating ? `Set rating: ${ratingLabel(set.rating)}` : 'Rate set'}
					onclick={() => (rateSetId = set.id)}
				>
					{#each RATINGS as r (r.value)}<i class:on={!!set.rating && r.value <= set.rating}></i>{/each}
				</button>
				<button
					type="button"
					class="prev num"
					disabled={!p || set.completed}
					onclick={() => p && updateSet(set, { weightKg: p.weightKg, reps: p.reps })}
				>
					{p ? setSummary(p, unit) : '—'}
				</button>
				<button
					type="button"
					class="check"
					aria-label={set.completed ? 'Mark set not done' : 'Complete set'}
					aria-pressed={set.completed}
					onclick={() => toggle(set, i)}
				>
					<Icon name="check" size={20} />
				</button>
			</div>
			</div>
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
			{#if showHeight}
				<label class="chip">
					<span>Height</span>
					<input
						bind:this={cableInput}
						inputmode="numeric"
						placeholder="–"
						data-select-all
						value={we.cableHeight ?? ''}
						onfocus={selectAll}
						onpointerup={selectAll}
						onchange={(e) => {
							const cableHeight = e.currentTarget.value.trim() || null;
							if (!cableHeight) cableOpen = false;
							updateExercise({ cableHeight });
						}}
					/>
				</label>
			{/if}
			{#if showSeat}
				<label class="chip">
					<span>Seat</span>
					<input
						bind:this={seatInput}
						inputmode="numeric"
						placeholder="–"
						data-select-all
						value={we.seatHeight ?? ''}
						onfocus={selectAll}
						onpointerup={selectAll}
						onchange={(e) => {
							const seatHeight = e.currentTarget.value.trim() || null;
							if (!seatHeight) seatOpen = false;
							updateExercise({ seatHeight });
						}}
					/>
				</label>
			{/if}
			{#if showSupport}
				<label class="chip">
					<span>Support</span>
					<input
						bind:this={supportInput}
						placeholder="–"
						data-select-all
						value={we.support ?? ''}
						onfocus={selectAll}
						onpointerup={selectAll}
						onchange={(e) => {
							const support = e.currentTarget.value.trim() || null;
							if (!support) supportOpen = false;
							updateExercise({ support });
						}}
					/>
				</label>
			{/if}
			<button
				type="button"
				class="add-note"
				aria-label="Add"
				aria-haspopup="dialog"
				onclick={() => (addOpen = true)}
			>
				<Icon name="plus" size={16} />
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

<Sheet
	open={rateSet != null}
	title="Rate set {rateIndex + 1} · {we.name}"
	onclose={() => (rateSetId = null)}
>
	{#if rateSet}
		<div class="rate-sheet">
			<Rating
				size="lg"
				value={rateSet.rating}
				onchange={(rating) => updateSet(rateSet, { rating })}
			/>
			<strong style:color={ratingColor(rateSet.rating)}>{ratingLabel(rateSet.rating) || 'Not rated'}</strong>
			<span class="hint">Tap a pill to rate this set. Tap it again to clear.</span>
			{#if rateSet.rating}
				<button
					type="button"
					class="btn danger block"
					onclick={() => {
						updateSet(rateSet, { rating: null });
						rateSetId = null;
					}}>Clear rating</button
				>
			{/if}
		</div>
	{/if}
</Sheet>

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
		{#if we.sets.length > 0}
			<button
				type="button"
				class="btn block"
				onclick={() => {
					addOpen = false;
					removeLastSet();
				}}><Icon name="minus" size={20} />Remove set</button
			>
		{/if}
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
		{#if !showHeight}
			<button type="button" class="btn block" onclick={() => addDetail('height')}><Icon name="updown" size={20} />Set cable height</button>
		{/if}
		{#if !showSeat}
			<button type="button" class="btn block" onclick={() => addDetail('seat')}><Icon name="seat" size={20} />Set seat</button>
		{/if}
		{#if !showSupport}
			<button type="button" class="btn block" onclick={() => addDetail('support')}><Icon name="hand" size={20} />Set support</button>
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
	.row .input:nth-of-type(2) {
		padding-left: 0.1rem;
		text-align: left;
	}
	.times {
		justify-self: end;
	}
	.unit,
	.times {
		font-size: 0.78rem;
		color: var(--steel);
	}
	.note {
		margin-bottom: 0.4rem;
		font-size: 0.85rem;
		font-style: italic;
		color: var(--ink-2);
	}
	.sets {
		display: grid;
		gap: 0.05rem;
	}
	.row {
		display: grid;
		grid-template-columns: 2rem 2.6rem 1.2rem 0.7rem 1.8rem auto 1fr 2.4rem;
		align-items: center;
		gap: 0.15rem;
		padding: 0.02rem 0;
		border-radius: var(--radius-sm);
		position: relative;
	}
	.row.rated {
		box-shadow: inset 4px 0 0 var(--rate);
	}
	.row.done {
		background: var(--done);
		animation: sweep 0.45s var(--ease);
	}
	.row .input.need {
		border-color: var(--danger);
		background: color-mix(in srgb, var(--danger) 14%, transparent);
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--danger) 35%, transparent);
	}
	.row.shake {
		animation: shake 0.4s;
	}
	.type {
		justify-self: start;
		width: 1.8rem;
		height: 32px;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--steel);
		font: inherit;
		font-weight: 850;
		cursor: pointer;
	}
	.type.warmup {
		color: var(--warn-ink);
		background: var(--warn-bg);
	}
	.type.failure {
		color: var(--danger);
		background: var(--fail-bg);
	}
	.rate {
		display: flex;
		align-items: center;
		gap: 2px;
		margin-left: 0.3rem;
		padding: 0.5rem 0.3rem;
		border: 0;
		background: none;
		cursor: pointer;
	}
	.rate i {
		display: block;
		width: 9px;
		height: 7px;
		border: 1.2px solid var(--ink);
		border-radius: 2px;
		transform: skewX(-18deg);
	}
	.rate i.on {
		background: var(--rate);
		border-color: var(--rate);
	}
	.swipe {
		position: relative;
		overflow: hidden;
		border-radius: var(--radius-sm);
	}
	.del {
		position: absolute;
		inset: 0 0 0 auto;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.3rem;
		padding: 0;
		border: 0;
		overflow: hidden;
		white-space: nowrap;
		background: var(--danger);
		color: var(--paper);
		font: inherit;
		font-size: 0.8rem;
		font-weight: 700;
		visibility: hidden;
		cursor: pointer;
	}
	.swipe.moved .del {
		visibility: visible;
	}
	.row {
		touch-action: pan-y;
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
	.rate-sheet {
		display: grid;
		justify-items: center;
		gap: 0.6rem;
		padding: 0.5rem 0 0.25rem;
	}
	.rate-sheet strong {
		font-size: 1.1rem;
	}
	.rate-sheet .hint {
		color: var(--steel);
		font-size: 0.8rem;
	}
	.rate-sheet .btn {
		margin-top: 0.4rem;
	}
	.prev {
		overflow: hidden;
		padding: 0;
		border: 0;
		background: none;
		color: var(--steel);
		font: inherit;
		font-size: 0.75rem;
		text-align: right;
		padding-right: 0.4rem;
		white-space: nowrap;
		text-overflow: ellipsis;
		cursor: pointer;
	}
	.prev:disabled {
		cursor: default;
	}
	.row .input {
		min-height: 32px;
		padding: 0.1rem 0.35rem 0.1rem 0;
		text-align: right;
		font-weight: 750;
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}
	.row .input:focus {
		border-color: var(--lime);
		box-shadow: none;
	}
	.check {
		display: grid;
		place-items: center;
		justify-self: end;
		height: 32px;
		border: 1.5px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--line-strong);
		cursor: pointer;
		transition:
			background-color 0.15s,
			color 0.15s,
			transform 0.1s;
	}
	.check:active {
		transform: scale(0.92);
	}
	.check[aria-pressed='true'] {
		background: var(--ok);
		border-color: var(--ok);
		color: var(--chrome);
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
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 1.5rem;
		padding: 0;
		border-radius: var(--radius-sm);
		background: transparent;
	}
	.chip span {
		font-size: 0.66rem;
		font-weight: 750;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--steel);
	}
	.chip input {
		width: 4.2rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 0.88rem;
		font-weight: 700;
	}
	.chip input:focus {
		outline: none;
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
	.add-note {
		display: inline-grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--steel);
		cursor: pointer;
	}
	.stack :global(.btn.block) {
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: 0.75rem;
		padding-left: 1rem;
	}
	.add-note:hover {
		color: var(--ink);
		background: var(--paper-2);
	}
	@keyframes sweep {
		from {
			background: linear-gradient(90deg, var(--ok) 0%, var(--done) 100%);
		}
	}
	@keyframes shake {
		25% {
			transform: translateX(-5px);
		}
		75% {
			transform: translateX(5px);
		}
	}
</style>
