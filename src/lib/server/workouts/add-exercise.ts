import { error } from '@sveltejs/kit';
import { and, asc, desc, eq, ne, sql } from 'drizzle-orm';
import { schema } from '../db';
import type { Tx } from './shared';

/** Setup values (cable/seat height, support, rep range) carried over from the last time this exercise was done. */
async function lastSetup(tx: Tx, userId: string, exerciseId: string, routineId: string | null = null) {
	const [row] = await tx
		.select({
			cableHeight: schema.workoutExercise.cableHeight,
			seatHeight: schema.workoutExercise.seatHeight,
			support: schema.workoutExercise.support,
			repRange: schema.workoutExercise.repRange
		})
		.from(schema.workoutExercise)
		.innerJoin(schema.workout, eq(schema.workout.id, schema.workoutExercise.workoutId))
		.where(
			and(
				eq(schema.workoutExercise.exerciseId, exerciseId),
				eq(schema.workout.userId, userId),
				eq(schema.workout.status, 'completed'),
				...(routineId ? [eq(schema.workout.routineId, routineId)] : [])
			)
		)
		.orderBy(desc(schema.workout.startedAt))
		.limit(1);
	if (!row && routineId) return lastSetup(tx, userId, exerciseId);
	return row ?? { cableHeight: null, seatHeight: null, support: null, repRange: null };
}

/** Non-warmup sets from the most recent completed session, in position order. */
async function lastWorkSets(tx: Tx, userId: string, exerciseId: string, routineId: string | null = null): Promise<{ weightKg: number | null; reps: number | null }[]> {
	const [prev] = await tx
		.select({ id: schema.workoutExercise.id })
		.from(schema.workoutExercise)
		.innerJoin(schema.workout, eq(schema.workout.id, schema.workoutExercise.workoutId))
		.where(
			and(
				eq(schema.workoutExercise.exerciseId, exerciseId),
				eq(schema.workout.userId, userId),
				eq(schema.workout.status, 'completed'),
				...(routineId ? [eq(schema.workout.routineId, routineId)] : [])
			)
		)
		.orderBy(desc(schema.workout.startedAt), asc(schema.workoutExercise.position))
		.limit(1);
	if (!prev) return routineId ? lastWorkSets(tx, userId, exerciseId) : [];

	return tx
		.select({ weightKg: schema.setLog.weightKg, reps: schema.setLog.reps })
		.from(schema.setLog)
		.where(and(eq(schema.setLog.workoutExerciseId, prev.id), ne(schema.setLog.type, 'warmup')))
		.orderBy(asc(schema.setLog.position));
}

export async function addExerciseTx(
	tx: Tx,
	userId: string,
	workoutId: string,
	exerciseId: string,
	opts: {
		sets?: number;
		repRange?: string | null;
		weightKg?: number | null;
		cableHeight?: string | null;
		seatHeight?: string | null;
		support?: string | null;
	} = {}
) {
	const [ex] = await tx
		.select({ id: schema.exercise.id })
		.from(schema.exercise)
		.where(and(eq(schema.exercise.id, exerciseId), eq(schema.exercise.userId, userId)));
	if (!ex) error(400, 'Unknown exercise');

	const [{ max }] = await tx
		.select({ max: sql<number>`coalesce(max(${schema.workoutExercise.position}), -1)` })
		.from(schema.workoutExercise)
		.where(eq(schema.workoutExercise.workoutId, workoutId));

	const [{ routineId }] = await tx
		.select({ routineId: schema.workout.routineId })
		.from(schema.workout)
		.where(eq(schema.workout.id, workoutId));
	const setup = await lastSetup(tx, userId, exerciseId, routineId);
	const previous = await lastWorkSets(tx, userId, exerciseId, routineId);
	const lastWorkingWeight = previous.at(-1)?.weightKg ?? opts.weightKg ?? null;
	const [we] = await tx
		.insert(schema.workoutExercise)
		.values({
			workoutId,
			exerciseId,
			position: Number(max) + 1,
			cableHeight: opts.cableHeight ?? setup.cableHeight,
			seatHeight: opts.seatHeight ?? setup.seatHeight,
			support: opts.support ?? setup.support,
			repRange: opts.repRange ?? setup.repRange
		})
		.returning({ id: schema.workoutExercise.id });

	const n = Math.max(1, opts.sets ?? 3);
	await tx.insert(schema.setLog).values(
		Array.from({ length: n }, (_, i) => {
			const prev = previous[i];
			return {
				workoutExerciseId: we.id,
				position: i,
				// Each set starts from the same set last time; extra sets use the last working weight.
				weightKg: prev?.weightKg ?? lastWorkingWeight,
				reps: prev?.reps ?? null
			};
		})
	);
	return we.id;
}
