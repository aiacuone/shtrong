import { and, asc, eq } from 'drizzle-orm';
import { RATING_MAX } from '$lib/format';
import { schema } from '../db';
import { addExerciseTx } from './add-exercise';
import type { OpContext, OpOf } from './ops';
import { clearRest, num, ownedWe, renumberExercises, text } from './shared';

/** Add, remove, swap, reorder and edit the exercises of a workout. */
export async function applyExerciseOp({ tx, userId, workout: w, bump }: OpContext, op: OpOf<'addExercise' | 'removeExercise' | 'replaceExercise' | 'moveExercise' | 'updateExercise'>) {
	switch (op.op) {
		case 'addExercise':
			await addExerciseTx(tx, userId, w.id, op.exerciseId);
			break;

		case 'removeExercise':
			await ownedWe(tx, w.id, op.weId);
			if (w.restWeId === op.weId) Object.assign(bump, clearRest());
			await tx.delete(schema.workoutExercise).where(eq(schema.workoutExercise.id, op.weId));
			await renumberExercises(tx, w.id);
			break;

		case 'replaceExercise': {
			const old = await ownedWe(tx, w.id, op.weId);
			if (old.exerciseId === op.exerciseId) break;
			if (w.restWeId === op.weId) Object.assign(bump, clearRest());
			await tx.delete(schema.workoutExercise).where(eq(schema.workoutExercise.id, op.weId));
			// Fresh card with one empty set, in the same position as the one it replaces.
			const newWeId = await addExerciseTx(tx, userId, w.id, op.exerciseId, { sets: 1 });
			await tx
				.update(schema.workoutExercise)
				.set({ position: old.position })
				.where(eq(schema.workoutExercise.id, newWeId));
			await renumberExercises(tx, w.id);
			// Keep the routine in step, so the new exercise is there next time.
			if (w.routineId) {
				const [item] = await tx
					.select({ id: schema.routineExercise.id })
					.from(schema.routineExercise)
					.where(
						and(
							eq(schema.routineExercise.routineId, w.routineId),
							eq(schema.routineExercise.exerciseId, old.exerciseId)
						)
					)
					.limit(1);
				if (item) {
					await tx
						.update(schema.routineExercise)
						.set({ exerciseId: op.exerciseId, cableHeight: null, seatHeight: null, support: null, hitMethods: [] })
						.where(eq(schema.routineExercise.id, item.id));
					await tx
						.update(schema.routine)
						.set({ updatedAt: new Date() })
						.where(eq(schema.routine.id, w.routineId));
				}
			}
			break;
		}

		case 'moveExercise': {
			const list = await tx
				.select({ id: schema.workoutExercise.id, position: schema.workoutExercise.position })
				.from(schema.workoutExercise)
				.where(eq(schema.workoutExercise.workoutId, w.id))
				.orderBy(asc(schema.workoutExercise.position));
			const i = list.findIndex((x) => x.id === op.weId);
			const j = i + (op.dir === 'up' ? -1 : 1);
			if (i < 0 || j < 0 || j >= list.length) break;
			await tx
				.update(schema.workoutExercise)
				.set({ position: j })
				.where(eq(schema.workoutExercise.id, list[i].id));
			await tx
				.update(schema.workoutExercise)
				.set({ position: i })
				.where(eq(schema.workoutExercise.id, list[j].id));
			break;
		}

		case 'updateExercise': {
			const weRow = await ownedWe(tx, w.id, op.weId);
			const p = op.patch ?? {};
			const set: Partial<typeof schema.workoutExercise.$inferInsert> = {};
			if ('cableHeight' in p) set.cableHeight = text(p.cableHeight, 20);
			if ('seatHeight' in p) set.seatHeight = text(p.seatHeight, 20);
			if ('support' in p) set.support = text(p.support, 20);
			if ('repRange' in p) set.repRange = text(p.repRange, 20);
			if ('rating' in p) set.rating = num(p.rating, 1, RATING_MAX, true);
			if ('notes' in p) set.notes = text(p.notes, 2000);
			if (Object.keys(set).length)
				await tx.update(schema.workoutExercise).set(set).where(eq(schema.workoutExercise.id, op.weId));
			if ('exerciseNotes' in p) {
				await tx
					.update(schema.exercise)
					.set({ notes: text(p.exerciseNotes, 2000) })
					.where(and(eq(schema.exercise.id, weRow.exerciseId), eq(schema.exercise.userId, userId)));
			}
			break;
		}
	}
}
