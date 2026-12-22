import { error } from '@sveltejs/kit';
import { and, asc, eq } from 'drizzle-orm';
import { HIT_BY_KEY } from '$lib/hit';
import type { HitLogData } from '$lib/types';
import { schema, type db } from '../db';

export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export const num = (v: unknown, min: number, max: number, int = false) => {
	if (v === null || v === undefined || v === '') return null;
	const n = Number(v);
	if (!Number.isFinite(n)) return null;
	const c = Math.min(max, Math.max(min, n));
	return int ? Math.round(c) : c;
};
export const text = (v: unknown, max = 40) =>
	typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

export async function ownedWe(tx: Tx, workoutId: string, weId: string) {
	const [we] = await tx
		.select()
		.from(schema.workoutExercise)
		.where(and(eq(schema.workoutExercise.id, weId), eq(schema.workoutExercise.workoutId, workoutId)));
	if (!we) error(404, 'Exercise not in this workout');
	return we;
}

export async function ownedSet(tx: Tx, workoutId: string, setId: string) {
	const [row] = await tx
		.select({ set: schema.setLog, we: schema.workoutExercise })
		.from(schema.setLog)
		.innerJoin(schema.workoutExercise, eq(schema.workoutExercise.id, schema.setLog.workoutExerciseId))
		.where(and(eq(schema.setLog.id, setId), eq(schema.workoutExercise.workoutId, workoutId)));
	if (!row) error(404, 'Set not in this workout');
	return row;
}

export async function ownedHit(tx: Tx, workoutId: string, hitId: string) {
	const [row] = await tx
		.select({ hit: schema.hitApplication })
		.from(schema.hitApplication)
		.innerJoin(
			schema.workoutExercise,
			eq(schema.workoutExercise.id, schema.hitApplication.workoutExerciseId)
		)
		.where(and(eq(schema.hitApplication.id, hitId), eq(schema.workoutExercise.workoutId, workoutId)));
	if (!row) error(404, 'HIT method not in this workout');
	return row.hit;
}

export async function ownedHitLog(tx: Tx, workoutId: string, logId: string) {
	const [row] = await tx
		.select({ log: schema.hitLog, hit: schema.hitApplication })
		.from(schema.hitLog)
		.innerJoin(schema.hitApplication, eq(schema.hitApplication.id, schema.hitLog.hitApplicationId))
		.innerJoin(
			schema.workoutExercise,
			eq(schema.workoutExercise.id, schema.hitApplication.workoutExerciseId)
		)
		.where(and(eq(schema.hitLog.id, logId), eq(schema.workoutExercise.workoutId, workoutId)));
	if (!row) error(404, 'HIT entry not in this workout');
	return row;
}

export async function renumberSets(tx: Tx, weId: string) {
	const rows = await tx
		.select({ id: schema.setLog.id })
		.from(schema.setLog)
		.where(eq(schema.setLog.workoutExerciseId, weId))
		.orderBy(asc(schema.setLog.position));
	for (const [i, r] of rows.entries())
		await tx.update(schema.setLog).set({ position: i }).where(eq(schema.setLog.id, r.id));
}

export async function renumberExercises(tx: Tx, workoutId: string) {
	const rows = await tx
		.select({ id: schema.workoutExercise.id })
		.from(schema.workoutExercise)
		.where(eq(schema.workoutExercise.workoutId, workoutId))
		.orderBy(asc(schema.workoutExercise.position));
	for (const [i, r] of rows.entries())
		await tx
			.update(schema.workoutExercise)
			.set({ position: i })
			.where(eq(schema.workoutExercise.id, r.id));
}

export function restUntil(seconds: number, weId: string) {
	return { restEndsAt: new Date(Date.now() + seconds * 1000), restTotalSec: seconds, restWeId: weId };
}

export function clearRest() {
	return { restEndsAt: null, restTotalSec: null, restWeId: null };
}

export function defaultLog(methodKey: string, hitId: string, position: number, weightKg: number | null) {
	const def = HIT_BY_KEY[methodKey];
	return {
		hitApplicationId: hitId,
		position,
		weightKg: def?.fields.includes('weight') ? weightKg : null,
		restSec: def?.fields.includes('rest') ? (def.defaultRest ?? null) : null,
		data: {} as HitLogData
	};
}
