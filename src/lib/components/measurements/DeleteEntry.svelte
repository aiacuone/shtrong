<script lang="ts">
	import { enhance } from '$app/forms';

	let { id, ondeleted }: { id: string; ondeleted: () => void } = $props();
</script>

<form
	method="POST"
	action="?/delete"
	class="del"
	use:enhance={() =>
		async ({ update }) => {
			await update();
			ondeleted();
		}}
>
	<input type="hidden" name="id" value={id} />
	<button
		class="btn danger block"
		onclick={(ev) => {
			if (!confirm('Delete this entry?')) ev.preventDefault();
		}}>Delete entry</button
	>
</form>

<style>
	.del {
		margin-top: 0.75rem;
	}
</style>
