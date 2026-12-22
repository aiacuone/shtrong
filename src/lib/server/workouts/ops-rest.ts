import { and, eq } from 'drizzle-orm';
import { schema } from '../db';
import type { OpContext, OpOf } from './ops';
import { clearRest, num, ownedWe, restUntil } from './shared';

/** The rest timer, and the rest time saved on an exercise. */
export async function applyRestOp({ tx, userId, workout: w, prefs, bump }: OpContext, op: OpOf<'setRest' | 'startRest' | 'adjustRest' | 'stopRest'>) {
	switch (op.op) {
		case 'setRest': {
			const we = await ownedWe(tx, w.id, op.weId);
			const seconds = op.seconds === null ? null : num(op.seconds, 0, 900, true);
			if (op.seconds !== null && seconds === null) break;
			await tx
				.update(schema.exercise)
				.set({ restSec: seconds })
				.where(and(eq(schema.exercise.id, we.exerciseId), eq(schema.exercise.userId, userId)));
			const stillRunning = w.restWeId === we.id && w.restEndsAt && w.restEndsAt.getTime() > Date.now();
			if (stillRunning) {
				const secs = seconds ?? prefs.defaultRestSec;
				if (secs > 0) Object.assign(bump, restUntil(secs, we.id));
				else Object.assign(bump, clearRest());
			}
			break;
		}

		case 'startRest': {
			const we = await ownedWe(tx, w.id, op.weId);
			const [ex] = await tx
				.select({ restSec: schema.exercise.restSec })
				.from(schema.exercise)
				.where(eq(schema.exercise.id, we.exerciseId));
			const s = num(op.seconds, 5, 900, true) ?? (ex?.restSec ?? prefs.defaultRestSec);
			if (s > 0) Object.assign(bump, restUntil(s, we.id));
			break;
		}

		case 'adjustRest': {
			if (!w.restEndsAt || !w.restWeId) break;
			const ends = new Date(w.restEndsAt.getTime() + (num(op.delta, -600, 600, true) ?? 0) * 1000);
			if (ends.getTime() <= Date.now()) {
				Object.assign(bump, clearRest());
			} else {
				bump.restEndsAt = ends;
				bump.restTotalSec = Math.max(
					w.restTotalSec ?? 0,
					Math.round((ends.getTime() - Date.now()) / 1000)
				);
			}
			break;
		}

		case 'stopRest':
			Object.assign(bump, clearRest());
			break;
	}
}
