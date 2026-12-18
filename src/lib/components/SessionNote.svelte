<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { joinNotePoints, notePoints } from '$lib/note-points';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	let {
		value,
		label,
		exercise,
		placeholder,
		sticky = false,
		open = $bindable(false),
		readonly = false,
		onchange
	}: {
		value: string | null;
		label: string;
		exercise?: string;
		placeholder: string;
		sticky?: boolean;
		open?: boolean;
		readonly?: boolean;
		onchange: (notes: string | null) => void;
	} = $props();

	type Point = { id: number; text: string };

	let seq = 0;
	let draft = $state<Point[]>([]);
	let body: HTMLDivElement | undefined = $state();

	const points = $derived(notePoints(value));

	// Opening the sheet (from the tile or the + menu) starts a fresh draft from the saved note.
	$effect(() => {
		if (!open) return;
		untrack(() => {
			const next = points.map((text) => ({ id: seq++, text }));
			draft = next.length ? next : [{ id: seq++, text: '' }];
		});
	});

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

	function save() {
		const next = joinNotePoints(draft.map((p) => p.text));
		if (next !== value) onchange(next);
		open = false;
	}

	function remove() {
		onchange(null);
		open = false;
	}
</script>

{#snippet pts()}
	<ul>
		{#each points as text, i (i)}
			<li>
				<span class="dot" aria-hidden="true"></span>
				<span class="text">{text}</span>
			</li>
		{/each}
	</ul>
{/snippet}

{#if value}
	<div class="note-field" class:sticky>
		{#if readonly}
			<div class="box readonly">{@render pts()}</div>
		{:else}
			<button type="button" class="box" aria-label="Edit {label.toLowerCase()}" onclick={() => (open = true)}>
				{@render pts()}
				<span class="edit-note" aria-hidden="true"><Icon name="pencil" size={14} /></span>
			</button>
		{/if}
	</div>
{/if}

<Sheet bind:open title={exercise ? `${label} · ${exercise}` : label}>
	<div class="points" class:sticky bind:this={body}>
		{#each draft as item, i (item.id)}
			<div class="point">
				<span class="dot" aria-hidden="true"></span>
				<input
					data-point={item.id}
					data-autofocus={i === draft.length - 1 ? '' : undefined}
					aria-label={label}
					placeholder={i === 0 ? placeholder : 'Add a point…'}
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
		<p class="hint">
			{sticky ? 'Shown every time you do this exercise.' : 'Shown on this workout and next time.'}
		</p>
	</div>
	{#snippet footer()}
		<div class="actions">
			<div class="pair">
				<button type="button" class="btn block" onclick={() => (open = false)}>Cancel</button>
				<button type="button" class="btn primary block" onclick={save}>Save</button>
			</div>
			{#if value}
				<button type="button" class="btn danger block" onclick={remove}>Delete {label.toLowerCase()}</button>
			{/if}
		</div>
	{/snippet}
</Sheet>

<style>
	.note-field {
		display: grid;
		min-width: 0;
		margin-bottom: 0.35rem;
	}
	.box {
		position: relative;
		--note-line: color-mix(in srgb, var(--lime) 8%, var(--line));
		--note-fill: color-mix(in srgb, var(--lime) 2%, var(--paper));
		--note-mark: color-mix(in srgb, var(--lime) 18%, var(--line));
		display: block;
		width: 100%;
		min-height: 2.2rem;
		padding: 0.3rem 1.7rem 0.3rem 0.5rem;
		border: 1px solid var(--note-line);
		border-left-width: 2px;
		border-left-color: var(--note-mark);
		border-radius: var(--radius-sm);
		background: var(--note-fill);
		color: var(--ink);
		font: inherit;
		text-align: left;
		cursor: pointer;
	}
	.box.readonly {
		padding-right: 0.5rem;
		cursor: default;
	}
	.sticky .box {
		--note-line: color-mix(in srgb, var(--warn-ink) 12%, var(--line));
		--note-fill: color-mix(in srgb, var(--warn-ink) 3%, var(--paper));
		--note-mark: color-mix(in srgb, var(--warn-ink) 20%, var(--line));
	}
	.sticky .dot {
		color: color-mix(in srgb, var(--warn-ink) 70%, var(--ink-2));
		background: color-mix(in srgb, var(--warn-ink) 70%, var(--ink-2));
	}
	.sticky .edit-note {
		color: color-mix(in srgb, var(--warn-ink) 28%, var(--steel));
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: 0.35rem;
		min-width: 0;
		min-height: 1.35rem;
	}
	.dot {
		width: 0.4rem;
		height: 0.4rem;
		margin-top: 0.42rem;
		border-radius: 50%;
		background: var(--ink);
		flex: none;
	}
	.text {
		flex: 1;
		min-width: 0;
		font-size: 0.9rem;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.edit-note {
		position: absolute;
		top: 0.2rem;
		right: 0.12rem;
		display: inline-grid;
		place-items: center;
		width: 1.35rem;
		height: 1.35rem;
		color: var(--steel);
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
	.point .dot {
		margin-top: 0;
	}
	input {
		flex: 1;
		min-width: 0;
		padding: 0.6rem 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 1rem;
	}
	input:focus {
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
	.remove-point:hover {
		color: var(--ink);
	}
	.add-point {
		display: inline-flex;
		align-items: center;
		justify-self: start;
		gap: 0.4rem;
		padding: 0.4rem 0.2rem;
		border: 0;
		background: transparent;
		color: var(--accent);
		font: inherit;
		font-weight: 600;
		cursor: pointer;
	}
	.hint {
		margin: 0;
		color: var(--steel);
		font-size: 0.8rem;
	}
	.actions {
		display: grid;
		gap: 0.5rem;
	}
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
</style>
