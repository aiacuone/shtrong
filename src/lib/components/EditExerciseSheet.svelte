<script lang="ts">
	import { toast } from '$lib/toast.svelte';
	import ExerciseForm from './ExerciseForm.svelte';
	import Sheet from './Sheet.svelte';

	export type EditedExercise = {
		id: string;
		name: string;
		muscleGroup: string;
		equipment: string;
		restSec: number | null;
		notes: string | null;
	};

	let {
		exerciseId,
		muscleGroups,
		equipment,
		onsaved,
		onclose
	}: {
		exerciseId: string | null;
		muscleGroups: string[];
		equipment: string[];
		onsaved: (ex: EditedExercise) => void;
		onclose: () => void;
	} = $props();

	let loaded = $state<EditedExercise | null>(null);
	let busy = $state(false);

	$effect(() => {
		const id = exerciseId;
		loaded = null;
		if (!id) return;
		fetch(`/api/exercises/${id}`)
			.then((r) => (r.ok ? r.json() : Promise.reject()))
			.then((ex: EditedExercise) => {
				if (exerciseId === id) loaded = ex;
			})
			.catch(() => {
				toast('Could not load the exercise', 'error');
				onclose();
			});
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!exerciseId || busy) return;
		busy = true;
		try {
			const res = await fetch(`/api/exercises/${exerciseId}`, {
				method: 'POST',
				body: new FormData(e.currentTarget as HTMLFormElement)
			});
			if (!res.ok) {
				toast((await res.json().catch(() => null))?.message ?? 'Could not save the exercise', 'error');
				return;
			}
			onsaved(await res.json());
			onclose();
		} finally {
			busy = false;
		}
	}
</script>

<Sheet open={!!exerciseId} title="Edit exercise" {onclose}>
	{#if loaded}
		{#key loaded.id}
			<form class="stack" onsubmit={save}>
				<p class="muted">Changes apply everywhere this exercise is used: all routines and past workouts.</p>
				<ExerciseForm values={loaded} {muscleGroups} {equipment} />
				<button class="btn primary block" disabled={busy}>Save</button>
			</form>
		{/key}
	{:else}
		<p class="muted">Loading…</p>
	{/if}
</Sheet>
