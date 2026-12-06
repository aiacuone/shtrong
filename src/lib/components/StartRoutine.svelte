<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { VariantChoice } from '$lib/server/routines';
	import Sheet from './Sheet.svelte';

	let {
		routineId,
		routineName,
		variants,
		children
	}: {
		routineId: string;
		routineName: string;
		variants: VariantChoice[];
		children: Snippet<[{ type: 'button' | 'submit'; onclick?: () => void }]>;
	} = $props();

	let open = $state(false);
	let picks = $state<Record<string, boolean>>({});

	function show() {
		picks = Object.fromEntries(variants.map((v) => [v.itemId, v.useVariant]));
		open = true;
	}

	function label(reps: string | null) {
		return reps ? `${reps.replace('-', '–')} reps` : '';
	}
</script>

{#if variants.length}
	{@render children({ type: 'button', onclick: show })}
	<Sheet bind:open title="Start {routineName}">
		<form method="POST" action="/workout/start" class="start-form" id="start-{routineId}">
			<input type="hidden" name="routineId" value={routineId} />
			<p class="muted">Choose today's variations. Suggested by alternating from last time.</p>
			{#each variants as v, i (v.itemId)}
				<div class="slot">
					<span class="eyebrow">{i + 1}</span>
					<div class="two">
						<button
							type="button"
							class="opt"
							class:on={!picks[v.itemId]}
							aria-pressed={!picks[v.itemId]}
							onclick={() => (picks[v.itemId] = false)}
						>
							<b>{v.main.name}</b>
							<span>{label(v.main.reps)}</span>
						</button>
						<button
							type="button"
							class="opt"
							class:on={picks[v.itemId]}
							aria-pressed={!!picks[v.itemId]}
							onclick={() => (picks[v.itemId] = true)}
						>
							<b>{v.variant.name}</b>
							<span>{label(v.variant.reps)}</span>
						</button>
					</div>
					{#if picks[v.itemId]}<input type="hidden" name="variant" value={v.itemId} />{/if}
				</div>
			{/each}
		</form>
		{#snippet footer()}
			<button type="submit" form="start-{routineId}" class="btn primary block">Start workout</button>
		{/snippet}
	</Sheet>
{:else}
	<form method="POST" action="/workout/start" style="display: contents">
		<input type="hidden" name="routineId" value={routineId} />
		{@render children({ type: 'submit' })}
	</form>
{/if}

<style>
	.start-form {
		display: grid;
		gap: 0.7rem;
	}
	.start-form p {
		margin: 0;
	}
	.slot {
		display: grid;
		gap: 0.4rem;
		padding: 0.6rem 0.7rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--paper-2);
	}
	.eyebrow {
		color: var(--steel);
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.08em;
	}
	.two {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 0.4rem;
	}
	.opt {
		display: grid;
		gap: 0.1rem;
		padding: 0.55rem 0.6rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink);
		font: inherit;
		text-align: center;
		cursor: pointer;
	}
	.opt b {
		font-size: 0.9rem;
	}
	.opt span {
		color: var(--ink-2);
		font-size: 0.75rem;
	}
	.opt.on {
		border-color: var(--accent);
		background: color-mix(in srgb, var(--accent) 18%, transparent);
	}
</style>
