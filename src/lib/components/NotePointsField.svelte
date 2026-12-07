<script lang="ts">
	import { tick } from 'svelte';
	import { joinNotePoints, notePoints } from '$lib/note-points';
	import Icon from './Icon.svelte';

	let { name, value = null, label = 'Notes' }: { name: string; value?: string | null; label?: string } = $props();

	type Point = { id: number; text: string };

	let seq = 0;
	let draft = $state<Point[]>([]);
	let body: HTMLDivElement | undefined = $state();
	// Seeded once from the saved value; the form owns the draft after that.
	// svelte-ignore state_referenced_locally
	const seed = notePoints(value).map((text) => ({ id: seq++, text }));
	// svelte-ignore state_referenced_locally
	draft = seed.length ? seed : [{ id: seq++, text: '' }];

	const joined = $derived(joinNotePoints(draft.map((p) => p.text)) ?? '');

	function focusPoint(id: number) {
		body?.querySelector<HTMLInputElement>(`[data-point="${id}"]`)?.focus();
	}

	async function addPoint(after?: number) {
		const next: Point = { id: seq++, text: '' };
		const at = after == null ? draft.length - 1 : draft.findIndex((p) => p.id === after);
		draft = [...draft.slice(0, at + 1), next, ...draft.slice(at + 1)];
		await tick();
		focusPoint(next.id);
	}

	function removePoint(id: number) {
		const index = draft.findIndex((p) => p.id === id);
		const focus = draft[index - 1] ?? draft[index + 1];
		draft = draft.filter((p) => p.id !== id);
		if (!draft.length) draft = [{ id: seq++, text: '' }];
		const target = focus ?? draft[0];
		tick().then(() => focusPoint(target.id));
	}

	function onKey(e: KeyboardEvent, id: number) {
		const current = draft.find((p) => p.id === id);
		if (!current) return;
		if (e.key === 'Enter') {
			e.preventDefault();
			if (current.text.trim()) addPoint(id);
		} else if (e.key === 'Backspace' && current.text === '' && draft.length > 1) {
			e.preventDefault();
			removePoint(id);
		}
	}
</script>

<div class="group" role="group" aria-label={label}>
	<span class="lbl">{label}</span>
	<input type="hidden" {name} value={joined} />
	<div class="points" bind:this={body}>
		{#each draft as item, i (item.id)}
			<div class="point">
				<span class="dot" aria-hidden="true"></span>
				<input
					data-point={item.id}
					aria-label={label}
					placeholder={i === 0 ? 'Form cues, setup, keep forever…' : 'Add a point…'}
					autocomplete="off"
					bind:value={item.text}
					onkeydown={(e) => onKey(e, item.id)}
				/>
				<button type="button" class="remove-point" aria-label="Remove dot point" onclick={() => removePoint(item.id)}>
					<Icon name="x" size={16} />
				</button>
			</div>
		{/each}
		<button type="button" class="add-point" onclick={() => addPoint()}>
			<Icon name="plus" size={14} /> Add point
		</button>
	</div>
</div>

<style>
	.group {
		display: grid;
		gap: 0.3rem;
	}
	.lbl {
		font-size: 0.85rem;
		font-weight: 600;
		color: var(--ink-2);
	}
	.points {
		display: grid;
		gap: 0.5rem;
	}
	.point {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.15rem 0.35rem 0.15rem 0.75rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--paper-2);
	}
	.point:focus-within {
		border-color: var(--accent);
	}
	.dot {
		width: 0.4rem;
		height: 0.4rem;
		border-radius: 50%;
		background: color-mix(in srgb, var(--warn-ink) 70%, var(--ink-2));
		flex: none;
	}
	.point input {
		flex: 1;
		min-width: 0;
		padding: 0.6rem 0;
		border: 0;
		background: transparent;
		box-shadow: none;
		color: var(--ink);
		font: inherit;
		font-size: 1rem;
	}
	.point input:focus {
		outline: none;
	}
	.remove-point {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 2rem;
		height: 2rem;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--steel);
		cursor: pointer;
	}
	.add-point {
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		justify-self: start;
		min-height: 2.2rem;
		padding: 0 0.4rem;
		border: 0;
		background: none;
		color: var(--link);
		font: inherit;
		font-weight: 700;
		cursor: pointer;
	}
</style>
