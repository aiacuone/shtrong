import { and, asc, eq } from 'drizzle-orm';
import type { WorkoutState } from '$lib/types';
import { db, schema } from '../db';
import { exerciseRating, loadSetsAndHits, previousSessions } from '../history';

export async function getOwnedWorkout(userId: string, id: string) {
	const [w] = await db
		.select()
		.from(schema.workout)
		.where(and(eq(schema.workout.id, id), eq(schema.workout.userId, userId)));
	return w ?? null;
}

async function workoutExercises(workoutId: string) {
	return db
		.select({
			we: schema.workoutExercise,
			name: schema.exercise.name,
			muscleGroup: schema.exercise.muscleGroup,
			equipment: schema.exercise.equipment,
			restSec: schema.exercise.restSec,
			exerciseNotes: schema.exercise.notes
		})
		.from(schema.workoutExercise)
		.innerJoin(schema.exercise, eq(schema.exercise.id, schema.workoutExercise.exerciseId))
		.where(eq(schema.workoutExercise.workoutId, workoutId))
		.orderBy(asc(schema.workoutExercise.position));
}

export async function getWorkoutState(
	userId: string,
	workoutId: string,
	opts: { withPrevious?: boolean } = {}
): Promise<WorkoutState | null> {
	const w = await getOwnedWorkout(userId, workoutId);
	if (!w) return null;

	let routineName: string | null = null;
	if (w.routineId) {
		const [r] = await db
			.select({ name: schema.routine.name })
			.from(schema.routine)
			.where(eq(schema.routine.id, w.routineId));
		routineName = r?.name ?? null;
	}

	const rows = await workoutExercises(w.id);
	const { sets, hits } = await loadSetsAndHits(rows.map((r) => r.we.id));

	const withPrevious = opts.withPrevious ?? w.status === 'in_progress';
	const previous = withPrevious
		? await previousSessions(userId, [...new Set(rows.map((r) => r.we.exerciseId))], {
				excludeWorkoutId: w.id,
				routineId: w.routineId
			})
		: null;

	return {
		id: w.id,
		name: w.name,
		routineName,
		notes: w.notes,
		status: w.status,
		startedAt: w.startedAt.toISOString(),
		finishedAt: w.finishedAt?.toISOString() ?? null,
		version: w.version,
		restEndsAt: w.restEndsAt?.toISOString() ?? null,
		restTotalSec: w.restTotalSec,
		restWeId: w.restWeId,
		serverNow: new Date().toISOString(),
		exercises: rows.map(({ we, name, muscleGroup, equipment, restSec, exerciseNotes }) => ({
			id: we.id,
			exerciseId: we.exerciseId,
			name,
			muscleGroup,
			equipment,
			position: we.position,
			cableHeight: we.cableHeight,
			seatHeight: we.seatHeight,
			support: we.support,
			repRange: we.repRange,
			rating: exerciseRating(sets.get(we.id), we.rating),
			notes: we.notes,
			exerciseNotes,
			restSec,
			sets: sets.get(we.id) ?? [],
			hits: hits.get(we.id) ?? [],
			previous: previous?.get(we.exerciseId) ?? null
		}))
	};
}
