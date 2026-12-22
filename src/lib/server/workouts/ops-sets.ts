import { asc, eq } from 'drizzle-orm';
import { RATING_MAX } from '$lib/format';
import { schema } from '../db';
import type { OpContext, OpOf } from './ops';
import { num, ownedSet, ownedWe, renumberSets, restUntil } from './shared';

/** Add, remove and edit sets. Ticking a set off starts the rest timer. */
export async function applySetOp({ tx, workout: w, prefs, bump }: OpContext, op: OpOf<'addSet' | 'removeSet' | 'updateSet'>) {
	switch (op.op) {
		case 'addSet': {
			await ownedWe(tx, w.id, op.weId);
			const existing = await tx
				.select()
				.from(schema.setLog)
				.where(eq(schema.setLog.workoutExerciseId, op.weId))
				.orderBy(asc(schema.setLog.position));
			const last = existing.at(-1);
			await tx.insert(schema.setLog).values({
				workoutExerciseId: op.weId,
				position: existing.length,
				weightKg: last?.weightKg ?? null,
				reps: last?.completed ? last.reps : null
			});
			break;
		}

		case 'removeSet': {
			const { set } = await ownedSet(tx, w.id, op.setId);
			await tx.delete(schema.setLog).where(eq(schema.setLog.id, set.id));
			await renumberSets(tx, set.workoutExerciseId);
			break;
		}

		case 'updateSet': {
			const { set, we } = await ownedSet(tx, w.id, op.setId);
			const p = op.patch ?? {};
			const next: Partial<typeof schema.setLog.$inferInsert> = {};
			if ('weightKg' in p) next.weightKg = num(p.weightKg, 0, 2000);
			if ('reps' in p) next.reps = num(p.reps, 0, 1000, true);
			if ('rating' in p) next.rating = num(p.rating, 1, RATING_MAX, true);
			if (p.type && ['normal', 'warmup', 'failure'].includes(p.type)) next.type = p.type;
			if ('completed' in p) {
				next.completed = !!p.completed;
				next.completedAt = p.completed ? new Date() : null;
				if (p.completed && !set.completed) {
					const [ex] = await tx
						.select({ restSec: schema.exercise.restSec })
						.from(schema.exercise)
						.where(eq(schema.exercise.id, we.exerciseId));
					const secs = ex?.restSec ?? prefs.defaultRestSec;
					if (secs > 0) Object.assign(bump, restUntil(secs, we.id));
				}
			}
			if (Object.keys(next).length)
				await tx.update(schema.setLog).set(next).where(eq(schema.setLog.id, set.id));
			break;
		}
	}
}
