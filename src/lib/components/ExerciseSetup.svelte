<script lang="ts">
	import { tick } from 'svelte';
	import type { ExerciseSetupFields } from '$lib/types';
	import { selectAll } from '$lib/select-all';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	let {
		cableHeight,
		seatHeight,
		support,
		onchange,
		onhit,
		onnote,
		onvariant,
		onaddset,
		hideMenu = false,
		request = null,
		onrequest,
		onshown
	}: {
		cableHeight: string | null;
		seatHeight: string | null;
		support: string | null;
		onchange: (patch: Partial<ExerciseSetupFields>) => void;
		onhit?: () => void;
		onnote?: () => void;
		onvariant?: () => void;
		onaddset?: () => void;
		hideMenu?: boolean;
		request?: 'height' | 'seat' | 'support' | null;
		onrequest?: () => void;
		onshown?: (shown: { height: boolean; seat: boolean; support: boolean }) => void;
	} = $props();

	let addOpen = $state(false);
	let setupOpen = $state(false);
	let draftCable = $state('');
	let draftSeat = $state('');
	let draftSupport = $state('');
	let cableOpen = $state(false);
	let seatOpen = $state(false);
	let supportOpen = $state(false);
	let cableInput: HTMLInputElement | undefined = $state();
	let seatInput: HTMLInputElement | undefined = $state();
	let supportInput: HTMLInputElement | undefined = $state();
	// Drafts track edits before the parent prop updates. Absent means "use the prop".
	let heightDraft = $state<string | null | undefined>(undefined);
	let seatDraft = $state<string | null | undefined>(undefined);
	let supportDraft = $state<string | null | undefined>(undefined);
	const height = $derived(heightDraft !== undefined ? heightDraft : cableHeight);
	const seat = $derived(seatDraft !== undefined ? seatDraft : seatHeight);
	const supportValue = $derived(supportDraft !== undefined ? supportDraft : support);

	const tags = $derived(
		[
			{ label: 'Height', value: height },
			{ label: 'Seat', value: seat },
			{ label: 'Support', value: supportValue }
		].filter((t): t is { label: string; value: string } => !!t.value)
	);
	function openSetup() {
		draftCable = height ?? '';
		draftSeat = seat ?? '';
		draftSupport = supportValue ?? '';
		setupOpen = true;
	}
	const showHeight = $derived(cableOpen || !!height);
	const showSeat = $derived(seatOpen || !!seat);
	const showSupport = $derived(supportOpen || !!supportValue);
	const visible = $derived(showHeight || showSeat || showSupport);

	$effect(() => {
		onshown?.({ height: showHeight, seat: showSeat, support: showSupport });
	});

	$effect(() => {
		const kind = request;
		if (!kind) return;
		onrequest?.();
		addDetail(kind);
	});

	async function addDetail(kind: 'height' | 'seat' | 'support') {
		addOpen = false;
		if (kind === 'height') cableOpen = true;
		else if (kind === 'seat') seatOpen = true;
		else supportOpen = true;
		await tick();
		if (kind === 'height') cableInput?.focus();
		else if (kind === 'seat') seatInput?.focus();
		else supportInput?.focus();
	}
</script>

{#if hideMenu}
{#if visible}
<div class="setup">
	{#if showHeight}
		<label class="chip">
			<span>Height</span>
			<input
				bind:this={cableInput}
				inputmode="numeric"
				maxlength="20"
				placeholder="–"
				data-select-all
				value={height ?? ''}
				onfocus={selectAll}
				onpointerup={selectAll}
				onchange={(e) => {
					const next = e.currentTarget.value.trim() || null;
					heightDraft = next;
					if (!next) cableOpen = false;
					onchange({ cableHeight: next });
				}}
			/>
		</label>
	{/if}
	{#if showSeat}
		<label class="chip">
			<span>Seat</span>
			<input
				bind:this={seatInput}
				inputmode="numeric"
				maxlength="20"
				placeholder="–"
				data-select-all
				value={seat ?? ''}
				onfocus={selectAll}
				onpointerup={selectAll}
				onchange={(e) => {
					const next = e.currentTarget.value.trim() || null;
					seatDraft = next;
					if (!next) seatOpen = false;
					onchange({ seatHeight: next });
				}}
			/>
		</label>
	{/if}
	{#if showSupport}
		<label class="chip">
			<span>Support</span>
			<input
				bind:this={supportInput}
				maxlength="20"
				placeholder="–"
				data-select-all
				value={supportValue ?? ''}
				onfocus={selectAll}
				onpointerup={selectAll}
				onchange={(e) => {
					const next = e.currentTarget.value.trim() || null;
					supportDraft = next;
					if (!next) supportOpen = false;
					onchange({ support: next });
				}}
			/>
		</label>
	{/if}
</div>
{/if}
{:else}
<div class="tools">
	{#each tags as t (t.label)}
		<button type="button" class="tag" aria-label="Edit setup: {t.label} {t.value}" onclick={openSetup}>
			<span>{t.label}</span><b>{t.value}</b>
		</button>
	{/each}
</div>
<div class="foot-btns">
	<button type="button" class="icon-sq" aria-label="Setup: cable height, seat, support" onclick={openSetup}>
		<Icon name="sliders" size={18} />
	</button>
	<button type="button" class="icon-sq" aria-label="Add" aria-haspopup="dialog" onclick={() => (addOpen = true)}>
		<Icon name="plus" size={18} />
	</button>
</div>

<Sheet bind:open={setupOpen} title="Setup">
	<form
		class="stack"
		id="setup-form"
		onsubmit={(e) => {
			e.preventDefault();
			const patch = {
				cableHeight: draftCable.trim() || null,
				seatHeight: draftSeat.trim() || null,
				support: draftSupport.trim() || null
			};
			heightDraft = patch.cableHeight;
			seatDraft = patch.seatHeight;
			supportDraft = patch.support;
			onchange(patch);
			setupOpen = false;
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
		<button type="submit" form="setup-form" class="btn primary block">Save</button>
	{/snippet}
</Sheet>

<Sheet bind:open={addOpen} title="Add">
	<div class="stack">
		{#if onaddset}
			<button type="button" class="btn block" onclick={() => { addOpen = false; onaddset?.(); }}>
				<Icon name="plus" size={20} />Add set
			</button>
		{/if}
		{#if onhit}
			<button type="button" class="btn block" onclick={() => { addOpen = false; onhit?.(); }}>
				<Icon name="bolt" size={20} />Add HIT method
			</button>
		{/if}
		{#if onnote}
			<button type="button" class="btn block" onclick={() => { addOpen = false; onnote?.(); }}>
				<Icon name="pin" size={20} />Add sticky note
			</button>
		{/if}
		{#if onvariant}
			<button type="button" class="btn block" onclick={() => { addOpen = false; onvariant?.(); }}>
				<Icon name="copy" size={20} />Add variation
			</button>
		{/if}
	</div>
</Sheet>
{/if}

<style>
	.setup {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.1rem 0.55rem;
		margin-top: 0.15rem;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.3rem;
		min-height: 1.5rem;
		padding: 0;
		border-radius: var(--radius-sm);
		background: transparent;
	}
	.chip span {
		font-size: 0.66rem;
		font-weight: 750;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--steel);
	}
	.chip input {
		width: 2.4rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 0.88rem;
		font-weight: 700;
	}
	.chip input:focus {
		outline: none;
	}
	.tools {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.15rem 0.35rem;
		min-width: 0;
	}
	.tag {
		display: inline-flex;
		align-items: baseline;
		gap: 0.3rem;
		min-height: 1.5rem;
		padding: 0;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		cursor: pointer;
	}
	.tag span {
		font-size: 0.66rem;
		font-weight: 750;
		letter-spacing: 0.06em;
		text-transform: uppercase;
		color: var(--steel);
	}
	.tag b {
		font-size: 0.88rem;
		font-weight: 700;
	}
	.foot-btns {
		display: flex;
		gap: 0.4rem;
	}
	.icon-sq {
		display: inline-grid;
		place-items: center;
		width: 2.4rem;
		height: 2.4rem;
		padding: 0;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-2);
		cursor: pointer;
	}
	.icon-sq:hover {
		color: var(--ink);
		background: var(--paper-2);
	}
	.grid3 {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.6rem;
	}
	.grid3 input {
		text-align: center;
	}
</style>
