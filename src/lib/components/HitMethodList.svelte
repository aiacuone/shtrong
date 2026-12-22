<script lang="ts">
	import { HIT_METHODS } from '$lib/hit';

	let {
		used,
		current = null,
		onpick
	}: {
		/** Method keys already on the exercise; shown but not pickable. */
		used: string[];
		/** The method being changed, if any. */
		current?: string | null;
		onpick: (methodKey: string) => void;
	} = $props();
</script>

<ul class="methods">
	{#each HIT_METHODS as m (m.key)}
		<li>
			<button type="button" style:--c={m.color} disabled={used.includes(m.key)} onclick={() => onpick(m.key)}>
				<span class="swatch"></span>
				<span class="m-text">
					<strong>{m.name}{m.key === current ? ' · current' : used.includes(m.key) ? ' · added' : ''}</strong>
					<span>{m.description}</span>
				</span>
			</button>
		</li>
	{/each}
</ul>

<style>
	.methods {
		display: grid;
		gap: 0.5rem;
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.methods button {
		display: flex;
		align-items: stretch;
		gap: 0.75rem;
		width: 100%;
		padding: 0.6rem;
		border: 1.5px solid var(--line);
		border-radius: var(--radius-sm);
		background: color-mix(in srgb, var(--c) 6%, var(--surface));
		text-align: left;
		font: inherit;
		cursor: pointer;
	}
	.methods button:hover:not(:disabled) {
		border-color: color-mix(in srgb, var(--c) 45%, var(--line-strong));
	}
	.methods button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.swatch {
		flex: none;
		width: 8px;
		border-radius: 4px;
		background: color-mix(in srgb, var(--c) 55%, var(--line-strong));
	}
	.m-text {
		display: grid;
		gap: 0.15rem;
	}
	.m-text span {
		font-size: 0.82rem;
		color: var(--ink-2);
	}
</style>
