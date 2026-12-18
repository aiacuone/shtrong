<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { tick } from 'svelte';
	import { onDismiss } from '$lib/dismiss';
	import { toast } from '$lib/toast.svelte';
	import EditExerciseSheet from '$lib/components/EditExerciseSheet.svelte';
	import ExerciseForm from '$lib/components/ExerciseForm.svelte';
	import ExercisePicker from '$lib/components/ExercisePicker.svelte';
	import ExerciseSetup from '$lib/components/ExerciseSetup.svelte';
	import HistorySessionNote from '$lib/components/HistorySessionNote.svelte';
	import HitBadge from '$lib/components/HitBadge.svelte';
	import Icon from '$lib/components/Icon.svelte';
	import Sheet from '$lib/components/Sheet.svelte';
	import StartRoutine from '$lib/components/StartRoutine.svelte';
	import { HIT_METHODS, hitMethod } from '$lib/hit';
	import { parseRepRange } from '$lib/rep-range';
	import { selectAll } from '$lib/select-all';
	import type { ExerciseSetupFields } from '$lib/types';
	import { ratingColor } from '$lib/format';
	import { kgToDisplay } from '$lib/units';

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
	let permanentOpen = $state<Record<string, boolean>>({});
	let menuFor = $state<string | null>(null);
	let routineMenu = $state(false);
	let replaceFor = $state<string | null>(null);
	let editingExerciseId = $state<string | null>(null);
	let replaceForm: HTMLFormElement | undefined = $state();
	let replaceItemId = $state('');
	let replaceExId = $state('');
	const replaceItem = $derived(data.items.find((it) => it.id === replaceFor) ?? null);

	let creatingFor = $state<string | null>(null);
	let createBusy = $state(false);
	const creatingItem = $derived(data.items.find((it) => it.id === creatingFor) ?? null);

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
	const replaced = new Map<string, string>();
	let variantFor = $state<string | null>(null);
	let pickingVariant = $state(false);
	let variantExercise = $state<{ id: string; name: string } | null>(null);
	let varMin = $state('');
	let varMax = $state('');
	const variantItem = $derived(data.items.find((it) => it.id === variantFor) ?? null);

	function openVariant(item: (typeof data.items)[number]) {
		const parts = parseRepRange(item.variantRepRange ?? item.repRange);
		variantExercise = item.variantExerciseId
			? { id: item.variantExerciseId, name: item.variantName ?? '' }
			: null;
		varMin = parts.min;
		varMax = parts.max;
		variantFor = item.id;
	}

	function closeVariant() {
		variantFor = null;
		pickingVariant = false;
	}
	let setCounts = $state<Record<string, number>>({});
	let weights = $state<Record<string, string>>({});

	const unit = $derived(data.prefs?.weightUnit ?? 'kg');

	const menuItem = $derived(data.items.find((it) => it.id === menuFor) ?? null);
	const menuIndex = $derived(data.items.findIndex((it) => it.id === menuFor));

	function setsOf(item: { id: string; targetSets: number }) {
		return setCounts[item.id] ?? item.targetSets;
	}

	// Grey hint for a blank weight: what this set was last time (or the last working weight).
	function lastSet(item: { exerciseId: string }, n: number) {
		const last = data.lastWeights[item.exerciseId] ?? [];
		return last[n] ?? last.at(-1) ?? null;
	}
	function weightHint(item: { exerciseId: string }, n: number) {
		const kg = lastSet(item, n)?.kg ?? null;
		return kg == null ? '–' : String(kgToDisplay(kg, unit));
	}
	// Last time's "75 kg × 8" for this exact set, if there was one.
	function lastText(item: { exerciseId: string }, n: number) {
		const s = (data.lastWeights[item.exerciseId] ?? [])[n];
		if (!s || s.kg == null) return '–';
		return `${kgToDisplay(s.kg, unit)} ${unit}${s.reps != null ? ` × ${s.reps}` : ''}`;
	}
	// Tint the hint by the rating that set got last time.
	function hintColor(item: { exerciseId: string }, n: number) {
		return ratingColor(lastSet(item, n)?.rating) || undefined;
	}

	function weightOf(item: { id: string; targetWeightKg: number | null }) {
		return weights[item.id] ?? kgToDisplay(item.targetWeightKg, unit);
	}

	async function changeSets(e: MouseEvent | null, item: { id: string; targetSets: number }, delta: number) {
		const next = Math.max(1, Math.min(20, setsOf(item) + delta));
		if (next === setsOf(item)) return;
		const button = e?.currentTarget as HTMLButtonElement | undefined;
		setCounts[item.id] = next;
		await tick();
		(document.getElementById('rt-' + item.id) as HTMLFormElement | null)?.requestSubmit();
		button?.blur();
	}

	function saveRow(e: FocusEvent, itemId: string) {
		const from = e.target;
		if (!(from instanceof HTMLElement) || !from.hasAttribute('data-target')) return;
		const next = e.relatedTarget;
		if (next instanceof HTMLElement && next.dataset.targetGroup === itemId) return;
		(document.getElementById('rt-' + itemId) as HTMLFormElement | null)?.requestSubmit();
	}

	const hitItem = $derived(data.items.find((it) => it.id === hitFor) ?? null);

	function pick(ex: { id: string }) {
		addId = ex.id;
		picking = false;
		queueMicrotask(() => addForm?.requestSubmit());
	}

	function methodsOf(item: { id: string; hitMethods: string[] }) {
		return hitOverrides[item.id] ?? item.hitMethods;
	}

	function hitMenuId(itemId: string, methodKey: string) {
		return `${itemId}:${methodKey}`;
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

	const autosave =
		() =>
		async ({
			update
		}: {
			update: (o?: { reset?: boolean; invalidateAll?: boolean }) => Promise<void>;
		}) =>
			update({ reset: false, invalidateAll: false });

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

	function noteOpen(itemId: string) {
		return !!permanentOpen[itemId];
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
				<form method="POST" action="?/rename" use:enhance={autosave}>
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

	<form method="POST" action="?/notes" class="notes" use:enhance={autosave}>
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
			{@const reps = parseRepRange(item.repRange)}
			{@const methods = methodsOf(item)}
			{@const hitColor = methods[0] ? hitMethod(methods[0]).color : null}
			{@const count = setsOf(item)}
			<li>
				<article
					class="card"
					class:hit={hitColor != null}
					style:--c={hitColor}
					onfocusout={(e) => saveRow(e, item.id)}
				>
					<header>
						<a class="title-link" href="/exercises/{item.exerciseId}?from=/routines/{data.routine.id}">
							<span class="ex-name">{item.name}</span>
							<span class="chart-ic"><Icon name="chart" size={16} /></span>
						</a>
						<button type="button" class="icon-btn" aria-label="Exercise options" onclick={() => (menuFor = item.id)}>
							<Icon name="more" />
						</button>
					</header>

					<form id="rt-{item.id}" method="POST" action="?/updateItem" use:enhance={autosave} hidden>
						<input type="hidden" name="itemId" value={item.id} />
						<input type="hidden" name="targetSets" value={count} />
						<input type="hidden" name="targetWeight" value={weightOf(item)} />
					</form>

					<div class="extras">
						<span>Reps</span>
						<input
							form="rt-{item.id}"
							name="repMin"
							type="text"
							inputmode="numeric"
							autocomplete="off"
							aria-label="Minimum reps"
							placeholder="8"
							data-select-all
							data-target
							data-target-group={item.id}
							value={reps.min}
							onfocus={selectAll}
							onpointerup={selectAll}
						/>
						<span aria-hidden="true">–</span>
						<input
							form="rt-{item.id}"
							name="repMax"
							type="text"
							inputmode="numeric"
							autocomplete="off"
							aria-label="Maximum reps"
							placeholder="12"
							data-select-all
							data-target
							data-target-group={item.id}
							value={reps.max}
							onfocus={selectAll}
							onpointerup={selectAll}
						/>
					</div>

					{#if item.variantExerciseId}
						<button type="button" class="variant-row" onclick={() => openVariant(item)}>
							<Icon name="reps" size={14} />
							<span class="v-label">Variation</span>
							<span class="v-name">{item.variantName}</span>
							<span class="v-reps">{item.variantRepRange ?? item.repRange ?? ''}</span>
						</button>
					{/if}

					<div class="sets" role="list" aria-label="{item.name} sets">
						<div class="srow shead" aria-hidden="true">
							<span>Set</span>
							<span class="r">{unit}</span>
							<span></span>
							<span></span>
							<span>Reps</span>
							<span class="r">Last time</span>
						</div>
						{#each Array(count) as _, n (n)}
							<div class="srow" role="listitem">
								<span class="idx">{n + 1}</span>
								<input
									class="input num"
									inputmode="decimal"
									autocomplete="off"
									aria-label="Weight in {unit}"
									placeholder={weightHint(item, n)}
									style:--hint={hintColor(item, n)}
									data-select-all
									data-target
									data-target-group={item.id}
									value={weightOf(item)}
									oninput={(e) => (weights[item.id] = e.currentTarget.value)}
									onfocus={selectAll}
									onpointerup={selectAll}
								/>
								<span class="unit">{unit}</span>
								<span class="times" aria-hidden="true">×</span>
								<span class="reps num">{reps.min || '8'}–{reps.max || '12'}</span>
								<span class="last num" style:color={hintColor(item, n) ?? 'var(--steel)'}>{(data.lastWeights[item.exerciseId] ?? [])[n] ? lastText(item, n) : '–'}</span>
							</div>
						{/each}
					</div>

					{#if methods.length}
						<div class="hits">
							{#each methods as key (key)}
								{@const menuId = hitMenuId(item.id, key)}
								{@const menuOpen = openHit === menuId}
								<div class="hit-chip" data-hit-menu>
									<button
										type="button"
										class="hit-badge"
										aria-label="{hitMethod(key).name} options"
										aria-expanded={menuOpen}
										aria-haspopup="menu"
										onclick={() => (openHit = menuOpen ? null : menuId)}
									>
										<HitBadge method={key} full />
									</button>
									{#if menuOpen}
										<div class="hit-menu" role="menu">
											<button
												type="button"
												role="menuitem"
												onclick={() => {
													openHit = null;
													hitReplace = key;
													hitFor = item.id;
												}}
											>
												Change
											</button>
											<button
												type="button"
												role="menuitem"
												class="remove"
												onclick={() => {
													openHit = null;
													removeHit(item.id, key);
												}}
											>
												Remove
											</button>
										</div>
									{/if}
								</div>
							{/each}
						</div>
					{/if}

					<HistorySessionNote
						hideButton
						open={noteOpen(item.id)}
						value={exerciseNote(item.exerciseId, item.exerciseNotes)}
						sticky
						label="Sticky note"
						placeholder="Form cues, setup, keep forever…"
						onchange={(notes) => {
							if (!notes) permanentOpen[item.id] = false;
							savePermanent(item.exerciseId, notes);
						}}
					/>

					<footer>
						<ExerciseSetup
								cableHeight={item.cableHeight}
								seatHeight={item.seatHeight}
								support={item.support}
								onchange={(patch) => saveSetup(item.id, patch)}
								onaddset={() => changeSets(null, item, 1)}
								onvariant={!item.variantExerciseId ? () => openVariant(item) : undefined}
								onhit={methods.length < HIT_METHODS.length
									? () => {
											hitReplace = null;
											hitFor = item.id;
										}
									: undefined}
								onnote={!exerciseNote(item.exerciseId, item.exerciseNotes) && !noteOpen(item.id)
									? () => (permanentOpen[item.id] = true)
									: undefined}
							/>
					</footer>
				</article>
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

<form method="POST" action="?/replaceItem" use:enhance={doReplace} bind:this={replaceForm} hidden>
	<input type="hidden" name="itemId" value={replaceItemId} />
	<input type="hidden" name="exerciseId" value={replaceExId} />
</form>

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
	use:enhance={() => async ({ update }) => update({ reset: false, invalidateAll: false })}
	hidden
>
	<input type="hidden" name="exerciseId" value={noteExercise} />
	<input type="hidden" name="notes" value={noteVal} />
</form>

<form
	method="POST"
	action="?/setup"
	bind:this={setupForm}
	use:enhance={() => async ({ update }) => update({ reset: false, invalidateAll: false })}
	hidden
>
	<input type="hidden" name="itemId" value={setupItem} />
	<input type="hidden" name="cableHeight" value={setupHeight} />
	<input type="hidden" name="seatHeight" value={setupSeat} />
	<input type="hidden" name="support" value={setupSupport} />
</form>

<Sheet open={!!menuItem} title={menuItem?.name ?? ''} onclose={() => (menuFor = null)}>
	{#if menuItem}
		<div class="stack">
			<div class="two">
				<form
					method="POST"
					action="?/move"
					use:enhance={() => async ({ update }) => {
						menuFor = null;
						await update();
					}}
				>
					<input type="hidden" name="itemId" value={menuItem.id} />
					<input type="hidden" name="dir" value="up" />
					<button class="btn block" disabled={menuIndex === 0}><Icon name="up" size={18} />Move up</button>
				</form>
				<form
					method="POST"
					action="?/move"
					use:enhance={() => async ({ update }) => {
						menuFor = null;
						await update();
					}}
				>
					<input type="hidden" name="itemId" value={menuItem.id} />
					<input type="hidden" name="dir" value="down" />
					<button class="btn block" disabled={menuIndex === data.items.length - 1}>
						<Icon name="down" size={18} />Move down
					</button>
				</form>
			</div>
			<button
				type="button"
				class="btn block"
				onclick={() => {
					editingExerciseId = menuItem.exerciseId;
					menuFor = null;
				}}><Icon name="pencil" size={18} />Edit exercise</button
			>
			<button
				type="button"
				class="btn block"
				onclick={() => {
					replaceFor = menuItem.id;
					menuFor = null;
				}}><Icon name="reps" size={18} />Replace exercise</button
			>
			<form
				method="POST"
				action="?/removeItem"
				use:enhance={() => async ({ update }) => {
					menuFor = null;
					await update();
				}}
			>
				<input type="hidden" name="itemId" value={menuItem.id} />
				<button class="btn danger block"><Icon name="trash" size={18} />Remove from routine</button>
			</form>
		</div>
	{/if}
</Sheet>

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

<Sheet open={!!replaceItem} title="Replace {replaceItem?.name ?? ''}" onclose={() => (replaceFor = null)}>
	{#if replaceItem}
		<p class="muted">
			Keeps its position, sets and rep range{replaceItem.repRange ? ` (${replaceItem.repRange})` : ''}. Logged history stays with the old exercise.
		</p>
		<ExercisePicker
			exercises={data.exercises}
			exclude={data.items.map((it) => it.exerciseId)}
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
			<ExerciseForm muscleGroups={data.muscleGroups} equipment={data.equipment} />
			<button class="btn primary block" disabled={createBusy}>Create and replace {creatingItem.name}</button>
		</form>
	{/if}
</Sheet>

<Sheet bind:open={picking} title="Add exercise">
	<ExercisePicker exercises={data.exercises} onpick={pick} />
</Sheet>

<Sheet open={!!variantItem} title="Variation · {variantItem?.name ?? ''}" onclose={closeVariant}>
	{#if variantItem}
		<form
			method="POST"
			action="?/setVariant"
			class="variant-form"
			use:enhance={() =>
				async ({ result, update }) => {
					await update({ reset: false, invalidateAll: true });
					if (result.type === 'success') closeVariant();
				}}
		>
			<input type="hidden" name="itemId" value={variantItem.id} />
			<input type="hidden" name="exerciseId" value={variantExercise?.id ?? ''} />
			<span class="v-eyebrow">Main exercise</span>
			<div class="v-box">
				{variantItem.name}
				<span class="muted">· {variantItem.repRange ?? 'no reps set'}</span>
			</div>
			<span class="v-eyebrow">Variation exercise</span>
			<button type="button" class="v-box v-pick" onclick={() => (pickingVariant = true)}>
				<span>{variantExercise?.name ?? 'Choose an exercise'}</span>
				<span class="v-change">{variantExercise ? 'Change' : 'Choose'}</span>
			</button>
			<span class="v-eyebrow">Reps</span>
			<div class="v-reps-in">
				<input
					name="repMin"
					inputmode="numeric"
					autocomplete="off"
					aria-label="Minimum reps"
					placeholder="8"
					bind:value={varMin}
					onfocus={selectAll}
				/>
				<span aria-hidden="true">–</span>
				<input
					name="repMax"
					inputmode="numeric"
					autocomplete="off"
					aria-label="Maximum reps"
					placeholder="12"
					bind:value={varMax}
					onfocus={selectAll}
				/>
			</div>
			<div class="v-actions">
				{#if variantItem.variantExerciseId}
					<button
						type="submit"
						class="btn danger block"
						formaction="?/removeVariant"
						formnovalidate
					>
						Remove variation
					</button>
				{/if}
				<button type="submit" class="btn primary block" disabled={!variantExercise}>Save</button>
			</div>
		</form>
	{/if}
</Sheet>

<Sheet bind:open={pickingVariant} title="Variation exercise">
	<ExercisePicker
		exercises={data.exercises}
		exclude={variantItem ? [variantItem.exerciseId] : []}
		onpick={(ex) => {
			variantExercise = { id: ex.id, name: ex.name };
			pickingVariant = false;
		}}
	/>
</Sheet>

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
		<ul class="methods">
			{#each HIT_METHODS as m (m.key)}
				<li>
					<button type="button" style:--c={m.color} disabled={used.includes(m.key)} onclick={() => addHit(m.key)}>
						<span class="swatch"></span>
						<span class="m-text">
							<strong
								>{m.name}{m.key === hitReplace ? ' · current' : used.includes(m.key) ? ' · added' : ''}</strong
							>
							<span>{m.description}</span>
						</span>
					</button>
				</li>
			{/each}
		</ul>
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
	.two {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}

	/* Exercise card: the same look as the live workout (ExerciseCard.svelte). */
	.card {
		padding: 0.6rem 0.7rem 0.45rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.card.hit {
		border-color: color-mix(in srgb, var(--c) 28%, var(--line-strong));
		background: color-mix(in srgb, var(--c) 6%, var(--surface));
	}
	.card > header {
		display: flex;
		align-items: start;
		gap: 0.5rem;
	}
	.title-link {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: flex-start;
		gap: 0.5rem;
		text-decoration: none;
	}
	.ex-name {
		font-size: 1.12rem;
		font-weight: 850;
		font-stretch: 112%;
		line-height: 1.2;
		color: var(--link);
		text-decoration: underline;
		text-decoration-thickness: 1.5px;
		text-underline-offset: 3px;
		text-decoration-color: color-mix(in srgb, var(--link) 40%, transparent);
	}
	.chart-ic {
		display: inline-flex;
		margin-top: 0.15rem;
		color: var(--link);
	}
	.extras {
		display: flex;
		align-items: center;
		gap: 0.2rem;
		margin-top: 0.15rem;
		font-size: 0.8rem;
		color: var(--steel);
	}
	.extras input {
		width: 1.8rem;
		padding: 0;
		border: 0;
		border-bottom: 1px solid transparent;
		border-radius: 0;
		background: transparent;
		color: var(--ink-2);
		font: inherit;
		font-weight: 700;
		text-align: center;
	}
	.extras input:focus {
		border-bottom-color: var(--lime);
		outline: none;
	}
	.variant-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		width: 100%;
		margin-top: 0.4rem;
		padding: 0.4rem 0.6rem;
		border: 1px dashed var(--line-strong);
		border-radius: var(--radius-sm);
		background: transparent;
		color: var(--ink-2);
		font: inherit;
		font-size: 0.8rem;
		text-align: left;
		cursor: pointer;
	}
	.variant-row .v-label {
		color: var(--steel);
		font-weight: 600;
	}
	.variant-row .v-name {
		flex: 1;
		min-width: 0;
		color: var(--ink);
		font-weight: 700;
	}
	.variant-row .v-reps {
		font-weight: 700;
		white-space: nowrap;
	}
	.variant-form {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 0.7rem;
	}
	.v-eyebrow {
		color: var(--steel);
		font-size: 0.7rem;
		font-weight: 600;
		letter-spacing: 0.08em;
		text-transform: uppercase;
	}
	.v-box {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 0.5rem;
		padding: 0.6rem 0.7rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--paper-2);
		color: var(--ink);
		font: inherit;
		font-weight: 600;
		text-align: left;
	}
	.v-pick {
		width: 100%;
		border-color: var(--accent);
		cursor: pointer;
	}
	.v-change {
		color: var(--accent);
		font-size: 0.8rem;
	}
	.v-reps-in {
		display: flex;
		align-items: center;
		gap: 0.6rem;
	}
	.v-reps-in input {
		flex: 1;
		min-width: 0;
		padding: 0.6rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--paper-2);
		color: var(--ink);
		font: inherit;
		font-size: 1rem;
		font-weight: 700;
		text-align: center;
	}
	.v-actions {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	.v-actions:has(> :only-child) {
		grid-template-columns: 1fr;
	}
	.sets {
		display: grid;
		gap: 0.1rem;
		margin-top: 0.35rem;
	}
	.srow {
		display: grid;
		grid-template-columns: 1.6rem 4.2rem 1.6rem 1.2rem 3.2rem 1fr;
		align-items: center;
		min-height: 34px;
	}
	.shead {
		min-height: 0;
		font-size: 0.62rem;
		font-weight: 800;
		letter-spacing: 0.12em;
		text-transform: uppercase;
		color: var(--steel);
	}
	.shead .r {
		text-align: right;
		padding-right: 0.35rem;
	}
	.last {
		font-size: 0.75rem;
		text-align: right;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.idx {
		font-weight: 850;
		color: var(--steel);
	}
	.srow .input {
		min-height: 32px;
		padding: 0.1rem 0.35rem 0.1rem 0;
		text-align: right;
		font-weight: 800;
		background: transparent;
		border-color: transparent;
		box-shadow: none;
	}
	.srow .input:focus {
		border-color: var(--lime);
		box-shadow: none;
	}
	.srow .input::placeholder {
		color: var(--hint, var(--steel));
		opacity: 1;
	}
	.unit,
	.times {
		font-size: 0.78rem;
		color: var(--steel);
	}
	.reps {
		font-weight: 700;
		color: var(--ink-2);
	}
	.card > footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.35rem 0.6rem;
		margin-top: 0.4rem;
		padding-top: 0.35rem;
		border-top: 1px dashed var(--line);
	}
	.tools {
		display: flex;
		flex: 1;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.15rem 0.35rem;
		min-width: 0;
	}
	.hits {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin-top: 0.5rem;
	}
	.hit-chip {
		position: relative;
	}
	.hit-badge {
		padding: 0;
		border: 0;
		border-radius: 4px;
		background: none;
		cursor: pointer;
	}
	.hit-badge:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.hit-menu {
		position: absolute;
		left: 0;
		bottom: calc(100% + 0.25rem);
		z-index: 5;
		display: grid;
		min-width: 10.5rem;
		padding: 0.25rem;
		border: 1.5px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	.hit-menu button {
		padding: 0.45rem 0.6rem;
		border: 0;
		border-radius: calc(var(--radius-sm) - 2px);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 0.88rem;
		font-weight: 650;
		text-align: left;
		cursor: pointer;
	}
	.hit-menu button:hover {
		background: var(--paper-2);
	}
	.hit-menu button.remove {
		color: var(--danger);
	}
	.hint {
		margin-bottom: 0.75rem;
		font-size: 0.88rem;
	}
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
	.delete-actions {
		display: grid;
		gap: 0.5rem;
	}
</style>
