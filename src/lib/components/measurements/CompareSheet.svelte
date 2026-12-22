<script lang="ts">
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import type { CompareRow } from '$lib/measurement-compare';
	import type { LengthUnit } from '$lib/units';

	let { open = $bindable(), rows, lu }: { open: boolean; rows: CompareRow[]; lu: LengthUnit } = $props();
</script>

<Sheet bind:open title="Since your last measurements">
	{#if rows.every((row) => row.prior == null)}
		<p class="compare-empty">This is the first full set, so there’s nothing earlier to compare.</p>
	{/if}
	<ul class="compare">
		{#each rows as row (row.label)}
			<li>
				<span class="name">{row.label}</span>
				{#if row.prior}
					<div class="span">
						<div class="reading">
							<span>{row.prior.when}</span>
							<strong class="num">{row.prior.value} {lu}</strong>
						</div>
						{#if row.prior.change === 'up'}
							<span class="delta" aria-label="up {row.prior.amount} {lu}">
								<Icon name="up" size={16} />{row.prior.amount} {lu}
							</span>
						{:else if row.prior.change === 'down'}
							<span class="delta" aria-label="down {row.prior.amount} {lu}">
								<Icon name="down" size={16} />{row.prior.amount} {lu}
							</span>
						{:else}
							<span class="delta same" aria-label="unchanged">-</span>
						{/if}
						<div class="reading now">
							<span>{row.currentWhen}</span>
							<strong class="num">{row.current} {lu}</strong>
						</div>
					</div>
				{:else}
					<div class="reading">
						<span>{row.currentWhen}</span>
						<strong class="num">{row.current} {lu}</strong>
					</div>
				{/if}
			</li>
		{/each}
	</ul>
	{#snippet footer()}
		<button type="button" class="btn primary block" onclick={() => (open = false)}>Done</button>
	{/snippet}
</Sheet>

<style>
	.compare-empty {
		margin: 0 0 0.85rem;
		color: var(--steel);
		font-size: 0.85rem;
	}
	.compare {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: 0.85rem;
	}
	.compare > li {
		display: grid;
		gap: 0.35rem;
		padding-bottom: 0.85rem;
		border-bottom: 1px solid var(--line);
	}
	.compare > li:last-child {
		border-bottom: 0;
		padding-bottom: 0;
	}
	.name {
		font-weight: 750;
	}
	.span {
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		gap: 0.65rem;
	}
	.reading {
		display: grid;
		gap: 0.1rem;
	}
	.reading span {
		color: var(--steel);
		font-size: 0.75rem;
	}
	.reading strong {
		font-size: 1.05rem;
	}
	.now {
		text-align: right;
	}
	.delta {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 0.1rem;
		font-weight: 750;
		font-variant-numeric: tabular-nums;
	}
	.delta.same {
		color: var(--steel);
		font-weight: 650;
	}
</style>
