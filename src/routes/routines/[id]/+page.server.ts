import { error, fail, redirect } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { HIT_BY_KEY } from '$lib/hit';
import { db, schema } from '$lib/server/db';
import { EQUIPMENT, MUSCLE_GROUPS, getOwnedExercise, listExercises } from '$lib/server/exercises';
import {
	getOwnedRoutine,
	latestExerciseSetup,
	routineItems,
	variantChoices,
	variantSuggestions,
	withKnownSetup
} from '$lib/server/routines';
import { exerciseHistory } from '$lib/server/history';
import { getPrefs, optNum, optStr, requireUser, str } from '$lib/server/util';
import { composeRepRange } from '$lib/rep-range';
import type { ExerciseSetupFields } from '$lib/types';
import { displayToKg } from '$lib/units';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, params }) => {
	const user = requireUser(locals);
	const routine = await getOwnedRoutine(user.id, params.id);
	if (!routine) error(404, 'Routine not found');
	const [items, exercises] = await Promise.all([routineItems([routine.id]), listExercises(user.id)]);
	const setups = await latestExerciseSetup(
		user.id,
		items.map((it) => it.exerciseId)
	);
	// Last time's working weights per set, shown as grey hints while a weight is blank.
	const lastWeights: Record<string, { kg: number | null; reps: number | null; rating: number | null }[]> = {};
	await Promise.all(
		[...new Set(items.map((it) => it.exerciseId))].map(async (id) => {
			const [last] = await exerciseHistory(user.id, id, { limit: 1, routineId: routine.id });
			lastWeights[id] = (last?.sets ?? []).filter((x) => x.type !== 'warmup').map((x) => ({ kg: x.weightKg, reps: x.reps, rating: x.rating }));
		})
	);
	const variants = variantChoices(items, await variantSuggestions(user.id, [routine.id]));
	return {
		routine,
		items: withKnownSetup(items, setups),
		lastWeights,
		exercises,
		variants,
		muscleGroups: MUSCLE_GROUPS,
		equipment: EQUIPMENT
	};
};

async function owned(locals: App.Locals, id: string) {
	const user = requireUser(locals);
	const routine = await getOwnedRoutine(user.id, id);
	if (!routine) error(404, 'Routine not found');
	return { user, routine };
}

async function touch(id: string) {
	await db.update(schema.routine).set({ updatedAt: new Date() }).where(eq(schema.routine.id, id));
}

async function ownedItem(routineId: string, itemId: string) {
	const [item] = await db
		.select()
		.from(schema.routineExercise)
		.where(and(eq(schema.routineExercise.id, itemId), eq(schema.routineExercise.routineId, routineId)));
	if (!item) error(404, 'Exercise not found');
	return item;
}

async function renumber(routineId: string) {
	const items = await routineItems([routineId]);
	await Promise.all(
		items.map((it, i) =>
			db.update(schema.routineExercise).set({ position: i }).where(eq(schema.routineExercise.id, it.id))
		)
	);
}

export const actions: Actions = {
	rename: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const name = str(await request.formData(), 'name');
		if (!name) return fail(400, { error: 'Name is required.' });
		await db
			.update(schema.routine)
			.set({ name: name.slice(0, 80), updatedAt: new Date() })
			.where(eq(schema.routine.id, routine.id));
		return { saved: true };
	},

	notes: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const notes = optStr(await request.formData(), 'notes');
		await db
			.update(schema.routine)
			.set({ notes, updatedAt: new Date() })
			.where(eq(schema.routine.id, routine.id));
		return { saved: true };
	},

	permanentNote: async ({ locals, params, request }) => {
		const { user, routine } = await owned(locals, params.id);
		const form = await request.formData();
		const exerciseId = str(form, 'exerciseId');
		const [row] = await db
			.select({ id: schema.routineExercise.id })
			.from(schema.routineExercise)
			.innerJoin(schema.exercise, eq(schema.exercise.id, schema.routineExercise.exerciseId))
			.where(
				and(
					eq(schema.routineExercise.routineId, routine.id),
					eq(schema.routineExercise.exerciseId, exerciseId),
					eq(schema.exercise.userId, user.id)
				)
			)
			.limit(1);
		if (!row) error(404, 'Exercise not found');
		await db
			.update(schema.exercise)
			.set({ notes: optStr(form, 'notes')?.slice(0, 2000) ?? null })
			.where(and(eq(schema.exercise.id, exerciseId), eq(schema.exercise.userId, user.id)));
	},

	addHit: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const form = await request.formData();
		const methodKey = str(form, 'methodKey');
		if (!HIT_BY_KEY[methodKey]) return fail(400, { error: 'Unknown HIT method.' });
		const item = await ownedItem(routine.id, str(form, 'itemId'));
		const fromKey = str(form, 'fromKey');
		let hitMethods = item.hitMethods;
		if (fromKey) {
			if (!hitMethods.includes(fromKey) || fromKey === methodKey) return;
			hitMethods = hitMethods.includes(methodKey)
				? hitMethods.filter((key) => key !== fromKey)
				: hitMethods.map((key) => (key === fromKey ? methodKey : key));
		} else {
			if (hitMethods.includes(methodKey)) return;
			hitMethods = [...hitMethods, methodKey];
		}
		await db
			.update(schema.routineExercise)
			.set({ hitMethods })
			.where(eq(schema.routineExercise.id, item.id));
		await touch(routine.id);
	},

	removeHit: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const form = await request.formData();
		const methodKey = str(form, 'methodKey');
		const item = await ownedItem(routine.id, str(form, 'itemId'));
		await db
			.update(schema.routineExercise)
			.set({ hitMethods: item.hitMethods.filter((key) => key !== methodKey) })
			.where(eq(schema.routineExercise.id, item.id));
		await touch(routine.id);
	},

	addExercise: async ({ locals, params, request }) => {
		const { user, routine } = await owned(locals, params.id);
		const exerciseId = str(await request.formData(), 'exerciseId');
		if (!(await getOwnedExercise(user.id, exerciseId))) return fail(400, { error: 'Unknown exercise.' });
		const [{ max }] = await db
			.select({ max: sql<number>`coalesce(max(${schema.routineExercise.position}), -1)` })
			.from(schema.routineExercise)
			.where(eq(schema.routineExercise.routineId, routine.id));
		await db.insert(schema.routineExercise).values({
			routineId: routine.id,
			exerciseId,
			position: Number(max) + 1,
			targetSets: 3
		});
		await touch(routine.id);
	},

	setVariant: async ({ locals, params, request }) => {
		const { user, routine } = await owned(locals, params.id);
		const form = await request.formData();
		const item = await ownedItem(routine.id, str(form, 'itemId'));
		const exerciseId = str(form, 'exerciseId');
		if (!exerciseId || exerciseId === item.exerciseId) return fail(400, { error: 'Pick a different exercise.' });
		if (!(await getOwnedExercise(user.id, exerciseId))) return fail(400, { error: 'Unknown exercise.' });
		const repRange = composeRepRange(str(form, 'repMin'), str(form, 'repMax')) || null;
		await db
			.update(schema.routineExercise)
			.set({ variantExerciseId: exerciseId, variantRepRange: repRange })
			.where(eq(schema.routineExercise.id, item.id));
		await touch(routine.id);
		return { saved: true };
	},

	removeVariant: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const item = await ownedItem(routine.id, str(await request.formData(), 'itemId'));
		await db
			.update(schema.routineExercise)
			.set({ variantExerciseId: null, variantRepRange: null })
			.where(eq(schema.routineExercise.id, item.id));
		await touch(routine.id);
		return { saved: true };
	},

	replaceItem: async ({ locals, params, request }) => {
		const { user, routine } = await owned(locals, params.id);
		const form = await request.formData();
		const item = await ownedItem(routine.id, str(form, 'itemId'));
		const exerciseId = str(form, 'exerciseId');
		if (!exerciseId || exerciseId === item.exerciseId) return fail(400, { error: 'Pick a different exercise.' });
		if (!(await getOwnedExercise(user.id, exerciseId))) return fail(400, { error: 'Unknown exercise.' });
		const swap = exerciseId === item.variantExerciseId;
		await db
			.update(schema.routineExercise)
			.set({
				exerciseId,
				cableHeight: null,
				seatHeight: null,
				support: null,
				...(swap ? { variantExerciseId: null, variantRepRange: null } : {})
			})
			.where(eq(schema.routineExercise.id, item.id));
		await touch(routine.id);
		return { replaced: { itemId: item.id, fromId: item.exerciseId, toId: exerciseId } };
	},

	updateItem: async ({ locals, params, request }) => {
		const { user, routine } = await owned(locals, params.id);
		const form = await request.formData();
		const prefs = await getPrefs(user.id);
		const sets = optNum(form, 'targetSets');
		const repRange =
			(form.has('repMin') || form.has('repMax')
				? composeRepRange(str(form, 'repMin'), str(form, 'repMax'))
				: optStr(form, 'repRange')
			)?.slice(0, 20) ?? null;
		await db
			.update(schema.routineExercise)
			.set({
				targetSets: Math.max(1, Math.min(20, Math.round(sets ?? 3))),
				repRange,
				targetWeightKg: displayToKg(str(form, 'targetWeight'), prefs.weightUnit)
			})
			.where(
				and(
					eq(schema.routineExercise.id, str(form, 'itemId')),
					eq(schema.routineExercise.routineId, routine.id)
				)
			);
		await touch(routine.id);
	},

	setup: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const form = await request.formData();
		const set: Partial<ExerciseSetupFields> = {};
		if (form.has('cableHeight')) set.cableHeight = optStr(form, 'cableHeight')?.slice(0, 20) ?? null;
		if (form.has('seatHeight')) set.seatHeight = optStr(form, 'seatHeight')?.slice(0, 20) ?? null;
		if (form.has('support')) set.support = optStr(form, 'support')?.slice(0, 20) ?? null;
		if (!Object.keys(set).length) return;
		await db
			.update(schema.routineExercise)
			.set(set)
			.where(
				and(eq(schema.routineExercise.id, str(form, 'itemId')), eq(schema.routineExercise.routineId, routine.id))
			);
		await touch(routine.id);
	},

	move: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const form = await request.formData();
		const itemId = str(form, 'itemId');
		const dir = str(form, 'dir') === 'up' ? -1 : 1;
		const items = await routineItems([routine.id]);
		const idx = items.findIndex((i) => i.id === itemId);
		const swap = items[idx + dir];
		if (idx < 0 || !swap) return;
		await db
			.update(schema.routineExercise)
			.set({ position: swap.position })
			.where(eq(schema.routineExercise.id, items[idx].id));
		await db
			.update(schema.routineExercise)
			.set({ position: items[idx].position })
			.where(eq(schema.routineExercise.id, swap.id));
		await renumber(routine.id);
	},

	removeItem: async ({ locals, params, request }) => {
		const { routine } = await owned(locals, params.id);
		const itemId = str(await request.formData(), 'itemId');
		await db
			.delete(schema.routineExercise)
			.where(and(eq(schema.routineExercise.id, itemId), eq(schema.routineExercise.routineId, routine.id)));
		await renumber(routine.id);
		await touch(routine.id);
	},

	delete: async ({ locals, params }) => {
		const { routine } = await owned(locals, params.id);
		await db.delete(schema.routine).where(eq(schema.routine.id, routine.id));
		redirect(303, '/routines');
	}
};
