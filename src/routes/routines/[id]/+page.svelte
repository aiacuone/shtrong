<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	import { onDismiss } from '$lib/dismiss';
	import EditExerciseSheet from '$lib/components/EditExerciseSheet.svelte';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import HitMethodList from '$lib/components/HitMethodList.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import ReplaceExerciseSheet from '$lib/components/routine/ReplaceExerciseSheet.svelte';
	import RoutineItemCard from '$lib/components/routine/RoutineItemCard.svelte';
	import RoutineItemMenu from '$lib/components/routine/RoutineItemMenu.svelte';
	import { saveQuietly } from '$lib/components/routine/save';
	import VariantSheet from '$lib/components/routine/VariantSheet.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import StartRoutine from '$lib/components/StartRoutine.svelte';
	import { hitMethod } from '$lib/hit';
	import type { ExerciseSetupFields } from '$lib/types';

	let { data } = $props();

	let picking = $state(false);
	let confirmingDelete = $state(false);
	let hitFor = $state<string | null>(null);
	let hitReplace = $state<string | null>(null);
	let openHit = $state<string | null>(null);
	let hitOverrides = $state<Record<string, string[]>>({});
	let addForm: HTMLFormElement | undefined = $state();
	let addId = $state('');
	let hitForm: HTMLFormElement | undefined = $state();
	let hitItemId = $state('');
	let hitMethodKey = $state('');
	let hitFromKey = $state('');
	let removeHitForm: HTMLFormElement | undefined = $state();
	let removeHitItemId = $state('');
	let removeHitKey = $state('');
	let setupForm: HTMLFormElement | undefined = $state();
	let setupItem = $state('');
	let setupHeight = $state('');
	let setupSeat = $state('');
	let setupSupport = $state('');
	let noteForm: HTMLFormElement | undefined = $state();
	let noteExercise = $state('');
	let noteVal = $state('');
	let savedNotes = $state<Record<string, string | null>>({});
	let menuFor = $state<string | null>(null);
	let routineMenu = $state(false);
	let variantSheet: VariantSheet | undefined = $state();
	let replaceSheet: ReplaceExerciseSheet | undefined = $state();
	let editingExerciseId = $state<string | null>(null);

	const unit = $derived(data.prefs?.weightUnit ?? 'kg');

	const menuItem = $derived(data.items.find((it) => it.id === menuFor) ?? null);
	const menuIndex = $derived(data.items.findIndex((it) => it.id === menuFor));
	const hitItem = $derived(data.items.find((it) => it.id === hitFor) ?? null);

	function pick(ex: { id: string }) {
		addId = ex.id;
		picking = false;
		queueMicrotask(() => addForm?.requestSubmit());
	}

	function methodsOf(item: { id: string; hitMethods: string[] }) {
		return hitOverrides[item.id] ?? item.hitMethods;
	}

	$effect(() => {
		if (!openHit) return;
		return onDismiss(
			(target) => target instanceof Element && !!target.closest('[data-hit-menu]'),
			() => (openHit = null)
		);
	});

	function closeHitSheet() {
		hitFor = null;
		hitReplace = null;
	}

	function addHit(methodKey: string) {
		const item = data.items.find((it) => it.id === hitFor);
		if (!item) return;
		const current = methodsOf(item);
		const from = hitReplace;
		if (from) {
			if (from === methodKey || !current.includes(from)) return;
			hitOverrides[item.id] = current.includes(methodKey)
				? current.filter((key) => key !== from)
				: current.map((key) => (key === from ? methodKey : key));
		} else {
			if (current.includes(methodKey)) return;
			hitOverrides[item.id] = [...current, methodKey];
		}
		hitItemId = item.id;
		hitMethodKey = methodKey;
		hitFromKey = from ?? '';
		closeHitSheet();
		queueMicrotask(() => hitForm?.requestSubmit());
	}

	function removeHit(itemId: string, methodKey: string) {
		const item = data.items.find((it) => it.id === itemId);
		if (!item) return;
		hitOverrides[itemId] = methodsOf(item).filter((key) => key !== methodKey);
		removeHitItemId = itemId;
		removeHitKey = methodKey;
		queueMicrotask(() => removeHitForm?.requestSubmit());
	}

	const saveHit =
		() =>
		async ({
			update
		}: {
			update: (o?: { reset?: boolean; invalidateAll?: boolean }) => Promise<void>;
		}) => {
			await update({ reset: false, invalidateAll: true });
			hitOverrides = {};
		};

	async function saveSetup(
		itemId: string,
		patch: Partial<ExerciseSetupFields>
	) {
		const item = data.items.find((it) => it.id === itemId);
		if (!item) return;
		Object.assign(item, patch);
		setupItem = itemId;
		setupHeight = item.cableHeight ?? '';
		setupSeat = item.seatHeight ?? '';
		setupSupport = item.support ?? '';
		await tick();
		setupForm?.requestSubmit();
	}

	function exerciseNote(exerciseId: string, stored: string | null) {
		return Object.hasOwn(savedNotes, exerciseId) ? savedNotes[exerciseId] : stored;
	}

	async function savePermanent(exerciseId: string, notes: string | null) {
		savedNotes[exerciseId] = notes;
		noteExercise = exerciseId;
		noteVal = notes ?? '';
		await tick();
		noteForm?.requestSubmit();
	}
</script>

<svelte:head><title>{data.routine.name} · Shtrong</title></svelte:head>

<div class="page workout">
	<div class="head">
		<div class="head-row">
			<div class="title">
				<form method="POST" action="?/rename" use:enhance={saveQuietly}>
					<input
						class="title-input"
						name="name"
						aria-label="Routine name"
						required
						maxlength="80"
						value={data.routine.name}
						onchange={(e) => e.currentTarget.form?.requestSubmit()}
					/>
				</form>
				<div class="sub">
					<a href="/routines">Routines</a>
					<span>{data.items.length} {data.items.length === 1 ? 'exercise' : 'exercises'}</span>
				</div>
			</div>
			<button type="button" class="icon-btn" aria-label="Routine options" onclick={() => (routineMenu = true)}>
				<Icon name="more-vertical" size={20} />
			</button>
			{#if data.items.length && !data.active}
				<StartRoutine routineId={data.routine.id} routineName={data.routine.name} variants={data.variants}>
					{#snippet children(btn)}
						<button class="btn primary" type={btn.type} onclick={btn.onclick}>Start</button>
					{/snippet}
				</StartRoutine>
			{/if}
		</div>
	</div>

	<form method="POST" action="?/notes" class="notes" use:enhance={saveQuietly}>
		<label class="field">
			Routine note
			<textarea name="notes" rows="2" onchange={(e) => e.currentTarget.form?.requestSubmit()}
				>{data.routine.notes ?? ''}</textarea
			>
		</label>
	</form>
	{#if data.active}
		<p class="muted start">Finish your current workout before starting another.</p>
	{/if}

	<ol class="cards">
		{#each data.items as item (item.id)}
			<li>
				<RoutineItemCard
					{item}
					routineId={data.routine.id}
					{unit}
					last={data.lastWeights[item.exerciseId] ?? []}
					methods={methodsOf(item)}
					note={exerciseNote(item.exerciseId, item.exerciseNotes)}
					bind:openHit
					onmenu={() => (menuFor = item.id)}
					onvariant={() => variantSheet?.show(item)}
					onhit={(replace) => {
						hitReplace = replace;
						hitFor = item.id;
					}}
					onremovehit={(key) => removeHit(item.id, key)}
					onsetup={(patch) => saveSetup(item.id, patch)}
					onnote={(notes) => savePermanent(item.exerciseId, notes)}
				/>
			</li>
		{:else}
			<li class="empty-state">Add the exercises for this routine.</li>
		{/each}
	</ol>

	<div class="workout-actions">
		<button type="button" class="btn dark" onclick={() => (picking = true)}>
			<Icon name="plus" size={18} />Exercise
		</button>
		<button type="button" class="btn danger" onclick={() => (confirmingDelete = true)}>Delete routine</button>
	</div>
</div>

<form method="POST" action="?/addExercise" use:enhance bind:this={addForm} hidden>
	<input type="hidden" name="exerciseId" value={addId} />
</form>

<form method="POST" action="?/addHit" use:enhance={saveHit} bind:this={hitForm} hidden>
	<input type="hidden" name="itemId" value={hitItemId} />
	<input type="hidden" name="methodKey" value={hitMethodKey} />
	<input type="hidden" name="fromKey" value={hitFromKey} />
</form>

<form method="POST" action="?/removeHit" use:enhance={saveHit} bind:this={removeHitForm} hidden>
	<input type="hidden" name="itemId" value={removeHitItemId} />
	<input type="hidden" name="methodKey" value={removeHitKey} />
</form>

<form
	method="POST"
	action="?/permanentNote"
	bind:this={noteForm}
	use:enhance={saveQuietly}
	hidden
>
	<input type="hidden" name="exerciseId" value={noteExercise} />
	<input type="hidden" name="notes" value={noteVal} />
</form>

<form
	method="POST"
	action="?/setup"
	bind:this={setupForm}
	use:enhance={saveQuietly}
	hidden
>
	<input type="hidden" name="itemId" value={setupItem} />
	<input type="hidden" name="cableHeight" value={setupHeight} />
	<input type="hidden" name="seatHeight" value={setupSeat} />
	<input type="hidden" name="support" value={setupSupport} />
</form>

<RoutineItemMenu
	item={menuItem}
	first={menuIndex === 0}
	last={menuIndex === data.items.length - 1}
	onedit={(item) => (editingExerciseId = item.exerciseId)}
	onreplace={(item) => replaceSheet?.show(item.id)}
	onclose={() => (menuFor = null)}
/>

<Sheet bind:open={routineMenu} title={data.routine.name}>
	<div class="stack">
		<button
			type="button"
			class="btn danger block"
			onclick={() => {
				routineMenu = false;
				confirmingDelete = true;
			}}
		>
			<Icon name="trash" size={18} />Delete routine
		</button>
	</div>
</Sheet>

<EditExerciseSheet
	exerciseId={editingExerciseId}
	muscleGroups={data.muscleGroups}
	equipment={data.equipment}
	onclose={() => (editingExerciseId = null)}
	onsaved={() => invalidateAll()}
/>

<Sheet bind:open={picking} title="Add exercise">
	<ExercisePicker exercises={data.exercises} onpick={pick} />
</Sheet>

<VariantSheet bind:this={variantSheet} items={data.items} exercises={data.exercises} />

<ReplaceExerciseSheet
	bind:this={replaceSheet}
	items={data.items}
	exercises={data.exercises}
	muscleGroups={data.muscleGroups}
	equipment={data.equipment}
/>

<Sheet open={!!hitFor} title={hitReplace ? 'Change HIT method' : 'Add HIT method'} onclose={closeHitSheet}>
	{#if hitItem}
		{@const used = methodsOf(hitItem)}
		<p class="muted hint">
			{#if hitReplace}
				Replace <strong>{hitMethod(hitReplace).name}</strong> on <strong>{hitItem.name}</strong>.
			{:else}
				Applied to <strong>{hitItem.name}</strong> when this routine starts.
			{/if}
		</p>
		<HitMethodList {used} current={hitReplace} onpick={addHit} />
	{/if}
</Sheet>

<Sheet bind:open={confirmingDelete} title="Delete routine?">
	<p class="muted">
		Remove <strong>{data.routine.name}</strong> from your list? Past workouts stay in history.
	</p>
	{#snippet footer()}
		<form method="POST" action="?/delete" class="delete-actions">
			<button type="button" class="btn block" onclick={() => (confirmingDelete = false)}>Cancel</button>
			<button class="btn danger block">Delete routine</button>
		</form>
	{/snippet}
</Sheet>

<style>
	.workout {
		padding-top: 0;
	}
	.head {
		position: sticky;
		top: calc(58px + env(safe-area-inset-top));
		z-index: 15;
		margin: 0 -1rem 0.9rem;
		padding: 0.7rem 1rem;
		background: var(--topbar);
		backdrop-filter: blur(10px);
		border-bottom: 1px solid var(--line);
	}
	.head-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.title {
		flex: 1;
		min-width: 0;
	}
	.title-input {
		width: 100%;
		margin: 0;
		padding: 0;
		border: 0;
		border-bottom: 1.5px solid transparent;
		border-radius: 0;
		background: transparent;
		font: inherit;
		font-size: 1.35rem;
		font-stretch: 118%;
		font-weight: 850;
		line-height: 1.15;
		color: var(--ink);
	}
	.title-input:hover,
	.title-input:focus {
		border-bottom-color: var(--line-strong);
		outline: none;
	}
	.sub {
		display: flex;
		align-items: center;
		gap: 0.6rem;
		font-size: 0.8rem;
		color: var(--steel);
	}
	.sub a {
		color: var(--steel);
	}
	.notes {
		margin-bottom: 0.9rem;
	}
	.start {
		margin: -0.4rem 0 0.9rem;
	}
	.cards {
		display: grid;
		gap: 0.9rem;
		margin: 0 0 0.6rem;
		padding: 0;
		list-style: none;
	}
	.empty-state {
		margin: 1rem 0;
		padding: 2rem 1rem;
		border: 1.5px dashed var(--line-strong);
		border-radius: var(--radius);
		text-align: center;
		color: var(--steel);
	}
	.workout-actions {
		display: flex;
		gap: 0.5rem;
	}
	.workout-actions .btn {
		flex: 1;
		min-width: 0;
		padding: 0 0.6rem;
		white-space: nowrap;
	}
	.hint {
		margin-bottom: 0.75rem;
		font-size: 0.88rem;
	}
	.delete-actions {
		display: grid;
		gap: 0.5rem;
	}
</style>
