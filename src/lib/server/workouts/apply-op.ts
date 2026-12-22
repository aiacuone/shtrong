import { error } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { db, schema } from '../db';
import { getPrefs } from '../util';
import { finishTx } from './finish';
import type { Op, OpContext, OpResult } from './ops';
import { applyExerciseOp } from './ops-exercises';
import { applyHitOp } from './ops-hits';
import { applyRestOp } from './ops-rest';
import { applySetOp } from './ops-sets';
import { text } from './shared';

/** Apply one edit to an in-progress workout. Locks its row, so edits from two devices never interleave. */
export async function applyOp(userId: string, workoutId: string, op: Op): Promise<OpResult> {
	const prefs = await getPrefs(userId);

	return db.transaction(async (tx) => {
		const [w] = await tx
			.select()
			.from(schema.workout)
			.where(and(eq(schema.workout.id, workoutId), eq(schema.workout.userId, userId)))
			.for('update');
		if (!w) error(404, 'Workout not found');
		if (w.status !== 'in_progress') error(409, 'Workout is no longer in progress');

		const bump: OpContext['bump'] = {};
		const ctx: OpContext = { tx, userId, workout: w, prefs, bump };

		switch (op.op) {
			case 'rename': {
				const name = text(op.name, 80);
				if (name) bump.name = name;
				if ('notes' in op) bump.notes = text(op.notes, 2000);
				break;
			}

			case 'addExercise':
			case 'removeExercise':
			case 'replaceExercise':
			case 'moveExercise':
			case 'updateExercise':
				await applyExerciseOp(ctx, op);
				break;

			case 'addSet':
			case 'removeSet':
			case 'updateSet':
				await applySetOp(ctx, op);
				break;

			case 'addHit':
			case 'removeHit':
			case 'updateHit':
			case 'addHitLog':
			case 'removeHitLog':
			case 'updateHitLog':
				await applyHitOp(ctx, op);
				break;

			case 'setRest':
			case 'startRest':
			case 'adjustRest':
			case 'stopRest':
				await applyRestOp(ctx, op);
				break;

			case 'finish':
				return finishTx(tx, w.id);

			case 'discard':
				await tx.delete(schema.workout).where(eq(schema.workout.id, w.id));
				return { status: 'discarded' };

			default:
				error(400, 'Unknown operation');
		}

		await tx
			.update(schema.workout)
			.set({ ...bump, version: sql`${schema.workout.version} + 1`, updatedAt: new Date() })
			.where(eq(schema.workout.id, w.id));
		return { status: 'in_progress' };
	});
}
