import { error } from '@sveltejs/kit';
import { asc, eq } from 'drizzle-orm';
import { HIT_BY_KEY } from '$lib/hit';
import { schema } from '../db';
import type { OpContext, OpOf } from './ops';
import { defaultLog, num, ownedHit, ownedHitLog, ownedWe, restUntil, text } from './shared';

/** HIT methods on an exercise, and the entries logged under each. */
export async function applyHitOp({ tx, workout: w, bump }: OpContext, op: OpOf<'addHit' | 'removeHit' | 'updateHit' | 'addHitLog' | 'removeHitLog' | 'updateHitLog'>) {
	switch (op.op) {
		case 'addHit': {
			await ownedWe(tx, w.id, op.weId);
			if (!HIT_BY_KEY[op.methodKey]) error(400, 'Unknown HIT method');
			const apps = await tx
				.select({ methodKey: schema.hitApplication.methodKey })
				.from(schema.hitApplication)
				.where(eq(schema.hitApplication.workoutExerciseId, op.weId));
			if (apps.some((a) => a.methodKey === op.methodKey)) break;

			const lastSet = (
				await tx
					.select()
					.from(schema.setLog)
					.where(eq(schema.setLog.workoutExerciseId, op.weId))
					.orderBy(asc(schema.setLog.position))
			)
				.filter((s) => s.weightKg != null)
				.at(-1);

			const [hit] = await tx
				.insert(schema.hitApplication)
				.values({ workoutExerciseId: op.weId, methodKey: op.methodKey, position: apps.length })
				.returning({ id: schema.hitApplication.id });
			await tx.insert(schema.hitLog).values(defaultLog(op.methodKey, hit.id, 0, lastSet?.weightKg ?? null));
			break;
		}

		case 'removeHit':
			await ownedHit(tx, w.id, op.hitId);
			await tx.delete(schema.hitApplication).where(eq(schema.hitApplication.id, op.hitId));
			break;

		case 'updateHit':
			await ownedHit(tx, w.id, op.hitId);
			await tx
				.update(schema.hitApplication)
				.set({ notes: text(op.notes, 2000) })
				.where(eq(schema.hitApplication.id, op.hitId));
			break;

		case 'addHitLog': {
			const hit = await ownedHit(tx, w.id, op.hitId);
			const logs = await tx
				.select()
				.from(schema.hitLog)
				.where(eq(schema.hitLog.hitApplicationId, hit.id))
				.orderBy(asc(schema.hitLog.position));
			const last = logs.at(-1);
			const base = defaultLog(hit.methodKey, hit.id, logs.length, last?.weightKg ?? null);
			if (hit.methodKey === 'drop_set' && last?.weightKg != null)
				base.weightKg = Math.round(last.weightKg * 0.75 * 4) / 4;
			if (last && hit.methodKey === 'pre_exhaustion') base.data = last.data;
			await tx.insert(schema.hitLog).values(base);
			break;
		}

		case 'removeHitLog': {
			const { log } = await ownedHitLog(tx, w.id, op.logId);
			await tx.delete(schema.hitLog).where(eq(schema.hitLog.id, log.id));
			break;
		}

		case 'updateHitLog': {
			const { log, hit } = await ownedHitLog(tx, w.id, op.logId);
			const p = op.patch ?? {};
			const next: Partial<typeof schema.hitLog.$inferInsert> = {};
			if ('weightKg' in p) next.weightKg = num(p.weightKg, 0, 2000);
			if ('reps' in p) next.reps = num(p.reps, 0, 1000, true);
			if ('durationSec' in p) next.durationSec = num(p.durationSec, 0, 3600, true);
			if ('restSec' in p) next.restSec = num(p.restSec, 0, 600, true);
			if (p.data && typeof p.data === 'object') {
				next.data = {
					exerciseId: text(p.data.exerciseId, 64) ?? undefined,
					exerciseName: text(p.data.exerciseName, 80) ?? undefined
				};
			}
			if ('completed' in p) {
				next.completed = !!p.completed;
				next.completedAt = p.completed ? new Date() : null;
				const def = HIT_BY_KEY[hit.methodKey];
				if (p.completed && !log.completed && def?.defaultRest)
					Object.assign(bump, restUntil(def.defaultRest, hit.workoutExerciseId));
			}
			if (Object.keys(next).length)
				await tx.update(schema.hitLog).set(next).where(eq(schema.hitLog.id, log.id));
			break;
		}
	}
}
