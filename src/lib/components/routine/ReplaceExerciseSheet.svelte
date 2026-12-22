<script lang="ts">
	import { enhance } from '$app/forms';
	import ExerciseForm from '$lib/components/ExerciseForm.svelte';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import { toast } from '$lib/toast.svelte';
	import type { PickableExercise, RoutineItem } from './types';

	let {
		items,
		exercises,
		muscleGroups,
		equipment
	}: {
		items: RoutineItem[];
		exercises: PickableExercise[];
		muscleGroups: string[];
		equipment: string[];
	} = $props();

	let replaceFor = $state<string | null>(null);
	let replaceForm: HTMLFormElement | undefined = $state();
	let replaceItemId = $state('');
	let replaceExId = $state('');
	const replaceItem = $derived(items.find((it) => it.id === replaceFor) ?? null);

	let creatingFor = $state<string | null>(null);
	/** Names by exercise id, for the toast after a swap. */
	const replaced = new Map<string, string>();
	let createBusy = $state(false);
	const creatingItem = $derived(items.find((it) => it.id === creatingFor) ?? null);

	/** Open the picker for one exercise of the routine. */
	export function show(itemId: string) {
		replaceFor = itemId;
	}

	async function createAndReplace(e: SubmitEvent) {
		e.preventDefault();
		const item = creatingItem;
		if (!item || createBusy) return;
		createBusy = true;
		try {
			const res = await fetch('/api/exercises', { method: 'POST', body: new FormData(e.currentTarget as HTMLFormElement) });
			if (!res.ok) {
				toast((await res.json().catch(() => null))?.message ?? 'Could not create the exercise', 'error');
				return;
			}
			const ex = await res.json();
			replaced.set(ex.id, ex.name ?? '');
			replaceItemId = item.id;
			replaceExId = ex.id;
			creatingFor = null;
			queueMicrotask(() => replaceForm?.requestSubmit());
		} finally {
			createBusy = false;
		}
	}

	function pickReplacement(ex: { id: string }) {
		if (!replaceItem) return;
		replaceItemId = replaceItem.id;
		replaceExId = ex.id;
		replaced.set(ex.id, (ex as { name?: string }).name ?? '');
		replaceFor = null;
		queueMicrotask(() => replaceForm?.requestSubmit());
	}

	const doReplace = () => async ({ result, update }: { result: any; update: (o?: { reset?: boolean }) => Promise<void> }) => {
		await update({ reset: false });
		const r = result?.type === 'success' ? result.data?.replaced : null;
		if (!r) return;
		const names = replaced.get(r.toId);
		toast(`Replaced with ${names ?? 'new exercise'}`, 'ok', {
			label: 'Undo',
			run: () => {
				replaceItemId = r.itemId;
				replaceExId = r.fromId;
				queueMicrotask(() => replaceForm?.requestSubmit());
			}
		});
	};
</script>

<form method="POST" action="?/replaceItem" use:enhance={doReplace} bind:this={replaceForm} hidden>
	<input type="hidden" name="itemId" value={replaceItemId} />
	<input type="hidden" name="exerciseId" value={replaceExId} />
</form>

<Sheet open={!!replaceItem} title="Replace {replaceItem?.name ?? ''}" onclose={() => (replaceFor = null)}>
	{#if replaceItem}
		<p class="muted">
			Keeps its position, sets and rep range{replaceItem.repRange ? ` (${replaceItem.repRange})` : ''}. Logged history stays with the old exercise.
		</p>
		<ExercisePicker
			{exercises}
			exclude={items.map((it) => it.exerciseId)}
			onpick={pickReplacement}
			oncreate={() => {
				creatingFor = replaceItem.id;
				replaceFor = null;
			}}
		/>
	{/if}
</Sheet>

<Sheet open={!!creatingItem} title="New exercise" onclose={() => (creatingFor = null)}>
	{#if creatingItem}
		<form class="stack" onsubmit={createAndReplace}>
			<ExerciseForm {muscleGroups} {equipment} />
			<button class="btn primary block" disabled={createBusy}>Create and replace {creatingItem.name}</button>
		</form>
	{/if}
</Sheet>
