import { error } from '@sveltejs/kit';
import { and, eq } from 'drizzle-orm';
import { HIT_BY_KEY } from '$lib/hit';
import { db, schema } from '../db';
import { routineItems } from '../routines';
import { addExerciseTx } from './add-exercise';
import { defaultLog } from './shared';

export async function startWorkout(
	userId: string,
	routineId: string | null,
	variantItemIds: ReadonlySet<string> = new Set()
) {
	return db.transaction(async (tx) => {
		const [existing] = await tx
			.select({ id: schema.workout.id })
			.from(schema.workout)
			.where(and(eq(schema.workout.userId, userId), eq(schema.workout.status, 'in_progress')));
		if (existing) return existing.id;

		let name = 'Workout';
		let items: Awaited<ReturnType<typeof routineItems>> = [];
		if (routineId) {
			const [r] = await tx
				.select()
				.from(schema.routine)
				.where(and(eq(schema.routine.id, routineId), eq(schema.routine.userId, userId)));
			if (!r) error(404, 'Routine not found');
			name = r.name;
			items = await routineItems([r.id], tx);
		}

		const [w] = await tx
			.insert(schema.workout)
			.values({ userId, name, routineId: routineId ?? null })
			.returning({ id: schema.workout.id });

		for (const it of items) {
			const useVariant = !!it.variantExerciseId && variantItemIds.has(it.id);
			const weId = await addExerciseTx(tx, userId, w.id, useVariant ? (it.variantExerciseId as string) : it.exerciseId, {
				sets: it.targetSets,
				repRange: useVariant ? (it.variantRepRange ?? it.repRange) : it.repRange,
				weightKg: it.targetWeightKg,
				cableHeight: it.cableHeight,
				seatHeight: it.seatHeight,
				support: it.support
			});
			let position = 0;
			for (const methodKey of it.hitMethods) {
				if (!HIT_BY_KEY[methodKey]) continue;
				const [hit] = await tx
					.insert(schema.hitApplication)
					.values({ workoutExerciseId: weId, methodKey, position: position++ })
					.returning({ id: schema.hitApplication.id });
				await tx.insert(schema.hitLog).values(defaultLog(methodKey, hit.id, 0, it.targetWeightKg));
			}
		}
		return w.id;
	});
}
