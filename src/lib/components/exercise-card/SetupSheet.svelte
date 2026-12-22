<script lang="ts">
	import Sheet from '$lib/components/Sheet.svelte';
	import type { ExerciseSetupFields } from '$lib/types';

	let {
		we,
		onsave
	}: {
		we: ExerciseSetupFields & { id: string; name: string };
		onsave: (setup: ExerciseSetupFields) => void;
	} = $props();

	let open = $state(false);
	let draftCable = $state('');
	let draftSeat = $state('');
	let draftSupport = $state('');

	export function show() {
		draftCable = we.cableHeight ?? '';
		draftSeat = we.seatHeight ?? '';
		draftSupport = we.support ?? '';
		open = true;
	}
</script>

<Sheet bind:open title="Setup · {we.name}">
	<form
		class="stack"
		id="setup-{we.id}"
		onsubmit={(e) => {
			e.preventDefault();
			onsave({
				cableHeight: draftCable.trim() || null,
				seatHeight: draftSeat.trim() || null,
				support: draftSupport.trim() || null
			});
			open = false;
		}}
	>
		<p class="muted">Kept with this exercise, so it shows next time too.</p>
		<div class="grid3">
			<label class="field">
				Cable
				<input inputmode="numeric" maxlength="3" data-autofocus bind:value={draftCable} />
			</label>
			<label class="field">
				Seat
				<input inputmode="numeric" maxlength="3" bind:value={draftSeat} />
			</label>
			<label class="field">
				Support
				<input maxlength="20" placeholder="e.g. 30°" bind:value={draftSupport} />
			</label>
		</div>
	</form>
	{#snippet footer()}
		<button type="submit" form="setup-{we.id}" class="btn primary block">Save</button>
	{/snippet}
</Sheet>

<style>
	.grid3 {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.6rem;
	}
	.grid3 input {
		text-align: center;
	}
</style>
