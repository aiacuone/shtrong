<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import type { RoutineItem } from './types';

	let {
		item,
		first,
		last,
		onedit,
		onreplace,
		onclose
	}: {
		/** The exercise whose menu is open, or null. */
		item: RoutineItem | null;
		first: boolean;
		last: boolean;
		onedit: (item: RoutineItem) => void;
		onreplace: (item: RoutineItem) => void;
		onclose: () => void;
	} = $props();
</script>

<Sheet open={!!item} title={item?.name ?? ''} {onclose}>
	{#if item}
		<div class="stack">
			<div class="two">
				<form
					method="POST"
					action="?/move"
					use:enhance={() => async ({ update }) => {
						onclose();
						await update();
					}}
				>
					<input type="hidden" name="itemId" value={item.id} />
					<input type="hidden" name="dir" value="up" />
					<button class="btn block" disabled={first}><Icon name="up" size={18} />Move up</button>
				</form>
				<form
					method="POST"
					action="?/move"
					use:enhance={() => async ({ update }) => {
						onclose();
						await update();
					}}
				>
					<input type="hidden" name="itemId" value={item.id} />
					<input type="hidden" name="dir" value="down" />
					<button class="btn block" disabled={last}>
						<Icon name="down" size={18} />Move down
					</button>
				</form>
			</div>
			<button
				type="button"
				class="btn block"
				onclick={() => {
					onedit(item);
					onclose();
				}}><Icon name="pencil" size={18} />Edit exercise</button
			>
			<button
				type="button"
				class="btn block"
				onclick={() => {
					onreplace(item);
					onclose();
				}}><Icon name="reps" size={18} />Replace exercise</button
			>
			<form
				method="POST"
				action="?/removeItem"
				use:enhance={() => async ({ update }) => {
					onclose();
					await update();
				}}
			>
				<input type="hidden" name="itemId" value={item.id} />
				<button class="btn danger block"><Icon name="trash" size={18} />Remove from routine</button>
			</form>
		</div>
	{/if}
</Sheet>

<style>
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
</style>
