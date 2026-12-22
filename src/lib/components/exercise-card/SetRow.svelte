<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import { RATINGS, ratingColor, ratingLabel, setSummary } from '$lib/format';
	import { selectAll } from '$lib/select-all';
	import { toast } from '$lib/toast.svelte';
	import type { SetType, SetView } from '$lib/types';
	import { displayToKg, kgToDisplay, parseCount, type WeightUnit } from '$lib/units';
	import type { SetRows } from './set-rows.svelte';

	let {
		set,
		label,
		prev,
		unit,
		rows,
		onupdate,
		ondelete
	}: {
		set: SetView;
		/** The set's number, or W for a warm-up. */
		label: string;
		/** The same set last time. */
		prev: SetView | null;
		unit: WeightUnit;
		/** State shared by the rows of one card. */
		rows: SetRows;
		onupdate: (patch: Partial<SetView>) => void;
		ondelete: () => void;
	} = $props();

	const SWIPE_W = 84;
	const NEXT_TYPE: Record<SetType, SetType> = { normal: 'warmup', warmup: 'failure', failure: 'normal' };

	let dragging = $state(false);
	let dragDx = $state(0);
	let swipeOrigin: { x: number; y: number; base: number; active: boolean } | null = null;
	let swallowClick = false;
	const swipeX = $derived(dragging ? dragDx : rows.openSwipe === set.id ? -SWIPE_W : 0);

	function swipeStart(e: PointerEvent) {
		if (e.pointerType === 'mouse') return;
		// A tap on the tick must never turn into a swipe.
		if (e.target instanceof Element && e.target.closest('.check')) {
			swipeOrigin = null;
			return;
		}
		swipeOrigin = { x: e.clientX, y: e.clientY, base: rows.openSwipe === set.id ? -SWIPE_W : 0, active: false };
		if (rows.openSwipe && rows.openSwipe !== set.id) rows.openSwipe = null;
	}
	function swipeMove(e: PointerEvent) {
		if (!swipeOrigin) return;
		const dx = e.clientX - swipeOrigin.x;
		const dy = e.clientY - swipeOrigin.y;
		if (!swipeOrigin.active) {
			if (Math.abs(dx) < 16 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
			swipeOrigin.active = true;
			dragging = true;
			(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
		}
		dragDx = Math.max(-SWIPE_W, Math.min(0, swipeOrigin.base + dx));
	}
	function swipeEnd() {
		swallowClick = !!swipeOrigin?.active;
		if (swallowClick) setTimeout(() => (swallowClick = false), 0);
		if (swipeOrigin?.active && dragging) rows.openSwipe = dragDx < -SWIPE_W / 2 ? set.id : null;
		dragging = false;
		swipeOrigin = null;
	}

	// Tap the rating bar to step Rough, Solid, Good, Great, then none. Long press clears.
	let rateHold: ReturnType<typeof setTimeout> | undefined;
	let rateHeld = false;
	function cycleRating() {
		const next = !set.rating ? 1 : set.rating >= RATINGS.length ? null : set.rating + 1;
		onupdate({ rating: next });
		rows.showRating(set.id, next);
	}
	function rateDown() {
		rateHeld = false;
		if (!set.rating) return;
		clearTimeout(rateHold);
		rateHold = setTimeout(() => {
			rateHeld = true;
			navigator.vibrate?.(30);
			onupdate({ rating: null });
			rows.showRating(set.id, null);
		}, 450);
	}
	function rateUp() {
		clearTimeout(rateHold);
	}

	/** Tick the set off, filling blanks from last time. Without reps it asks for them instead. */
	function toggle() {
		if (set.completed) return onupdate({ completed: false });
		const patch: Partial<SetView> = { completed: true };
		if (set.weightKg == null && prev?.weightKg != null) patch.weightKg = prev.weightKg;
		if (set.reps == null && prev?.reps != null) patch.reps = prev.reps;
		if ((patch.reps ?? set.reps) == null) {
			rows.askForReps(set.id);
			toast('Enter the reps to complete this set', 'error');
			return;
		}
		navigator.vibrate?.(30);
		onupdate(patch);
	}
</script>

<div class="swipe" class:moved={swipeX < 0} role="listitem">
	<button
		type="button"
		class="del"
		style:width="{-swipeX}px"
		tabindex={swipeX < 0 ? 0 : -1}
		aria-label="Delete set {label}"
		onclick={ondelete}
	>
		<Icon name="trash" size={16} /> Delete
	</button>
	<div
		class="row"
		class:done={set.completed}
		class:shake={rows.shake === set.id}
		class:rated={!!set.rating}
		style:--rate={ratingColor(set.rating)}
		style:transform="translateX({swipeX}px)"
		style:transition={dragging ? 'none' : 'transform 0.2s var(--ease)'}
		onpointerdown={swipeStart}
		onpointermove={swipeMove}
		onpointerup={swipeEnd}
		onpointercancel={swipeEnd}
		onclickcapture={(e) => {
			if (rows.openSwipe === set.id && !swallowClick) {
				rows.openSwipe = null;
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
			onclick={() => onupdate({ type: NEXT_TYPE[set.type] })}
		>
			{set.type === 'failure' ? 'F' : label}
		</button>
		<input
			class="input num"
			inputmode="decimal"
			aria-label="Weight"
			placeholder={kgToDisplay(prev?.weightKg, unit)}
			value={kgToDisplay(set.weightKg, unit)}
			onfocus={selectAll}
			onpointerup={selectAll}
			onchange={(e) => onupdate({ weightKg: displayToKg(e.currentTarget.value, unit) })}
		/>
		<span class="unit">{unit}</span>
		<span class="times" aria-hidden="true">×</span>
		<input
			class="input num"
			class:need={rows.needReps === set.id}
			aria-invalid={rows.needReps === set.id}
			inputmode="numeric"
			aria-label="Reps"
			placeholder={prev?.reps?.toString() ?? ''}
			value={set.reps ?? ''}
			onfocus={selectAll}
			onpointerup={selectAll}
			oninput={() => {
				if (rows.needReps === set.id) rows.needReps = null;
			}}
			onchange={(e) => onupdate({ reps: parseCount(e.currentTarget.value) })}
		/>
		<button
			type="button"
			class="rate"
			aria-label={set.rating ? `Set rating: ${ratingLabel(set.rating)}` : 'Rate set'}
			onpointerdown={rateDown}
			onpointerup={rateUp}
			onpointerleave={rateUp}
			oncontextmenu={(e) => e.preventDefault()}
			onclick={() => {
				if (rateHeld) {
					rateHeld = false;
					return;
				}
				cycleRating();
			}}
		>
			{#each RATINGS as r (r.value)}<i class:on={!!set.rating && r.value <= set.rating}></i>{/each}
			{#if rows.rateTip?.id === set.id}
				<span class="rate-tip" style:color={ratingColor(rows.rateTip.rating)}>{ratingLabel(rows.rateTip.rating) || 'Cleared'}</span>
			{/if}
		</button>
		<button
			type="button"
			class="prev num"
			style:color={prev?.rating ? ratingColor(prev.rating) : null}
			disabled={!prev || set.completed}
			onclick={() => prev && onupdate({ weightKg: prev.weightKg, reps: prev.reps })}
		>
			{prev ? setSummary(prev, unit) : '—'}
		</button>
		<button
			type="button"
			class="check"
			aria-label={set.completed ? 'Mark set not done' : 'Complete set'}
			aria-pressed={set.completed}
			onclick={toggle}
		>
			<Icon name="check" size={20} />
		</button>
	</div>
</div>

<style>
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
	.row {
		display: grid;
		grid-template-columns: 1.4rem 2.6rem 1.2rem 0.7rem 1.8rem auto 1fr 2.4rem;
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
		width: 1.4rem;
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
	.rate {
		position: relative;
		touch-action: manipulation;
		-webkit-user-select: none;
		user-select: none;
	}
	.rate-tip {
		position: absolute;
		right: 100%;
		top: 50%;
		transform: translateY(-50%);
		margin-right: 0.15rem;
		padding: 0.1rem 0.5rem;
		border-radius: 999px;
		border: 1px solid var(--line-strong);
		background: var(--surface);
		font-size: 0.72rem;
		font-weight: 750;
		white-space: nowrap;
		pointer-events: none;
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
