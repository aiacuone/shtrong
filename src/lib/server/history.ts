import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import type { HitLogView, HitView, Session, SetView, WorkoutExerciseState } from '$lib/types';
import { e1rm } from '$lib/units';
import { db, schema } from './db';

/** The exercise's rating is the rating of its first set; older workouts fall back to the exercise-level rating. */
export function exerciseRating(
	sets: { position: number; rating: number | null }[] | undefined,
	fallback: number | null
) {
	const first = sets && sets.length ? [...sets].sort((a, b) => a.position - b.position)[0] : undefined;
	return first?.rating ?? fallback;
}

export async function loadSetsAndHits(workoutExerciseIds: string[]) {
	const sets = new Map<string, SetView[]>();
	const hits = new Map<string, HitView[]>();
	if (!workoutExerciseIds.length) return { sets, hits };

	const [setRows, hitRows] = await Promise.all([
		db
			.select()
			.from(schema.setLog)
			.where(inArray(schema.setLog.workoutExerciseId, workoutExerciseIds))
			.orderBy(asc(schema.setLog.position)),
		db
			.select()
			.from(schema.hitApplication)
			.where(inArray(schema.hitApplication.workoutExerciseId, workoutExerciseIds))
			.orderBy(asc(schema.hitApplication.position))
	]);

	const logRows = hitRows.length
		? await db
				.select()
				.from(schema.hitLog)
				.where(
					inArray(
						schema.hitLog.hitApplicationId,
						hitRows.map((h) => h.id)
					)
				)
				.orderBy(asc(schema.hitLog.position))
		: [];

	for (const s of setRows) {
		const list = sets.get(s.workoutExerciseId) ?? [];
		list.push({
			id: s.id,
			position: s.position,
			type: s.type,
			weightKg: s.weightKg,
			reps: s.reps,
			rating: s.rating,
			completed: s.completed
		});
		sets.set(s.workoutExerciseId, list);
	}

	const logsByHit = new Map<string, HitLogView[]>();
	for (const l of logRows) {
		const list = logsByHit.get(l.hitApplicationId) ?? [];
		list.push({
			id: l.id,
			position: l.position,
			weightKg: l.weightKg,
			reps: l.reps,
			durationSec: l.durationSec,
			restSec: l.restSec,
			data: l.data ?? {},
			completed: l.completed
		});
		logsByHit.set(l.hitApplicationId, list);
	}

	for (const h of hitRows) {
		const list = hits.get(h.workoutExerciseId) ?? [];
		list.push({ id: h.id, methodKey: h.methodKey, notes: h.notes, logs: logsByHit.get(h.id) ?? [] });
		hits.set(h.workoutExerciseId, list);
	}

	return { sets, hits };
}

export function summarize(sets: SetView[]) {
	const work = sets.filter((s) => s.completed && s.type !== 'warmup');
	let top: number | null = null;
	let best: number | null = null;
	let reps = 0;
	let volume = 0;
	for (const s of work) {
		const w = s.weightKg ?? 0;
		const r = s.reps ?? 0;
		reps += r;
		volume += w * r;
		if (s.weightKg != null && (top == null || w > top)) top = w;
		if (r > 0 && s.weightKg != null) {
			const est = e1rm(w, r);
			if (best == null || est > best) best = est;
		}
	}
	return { topWeightKg: top, totalReps: reps, volumeKg: volume, bestE1rmKg: best };
}

export async function exerciseHistory(
	userId: string,
	exerciseId: string,
	opts: { excludeWorkoutId?: string; limit?: number; routineId?: string | null } = {}
): Promise<Session[]> {
	// Prefer sessions of the same routine; fall back to any routine when this exercise has none there.
	if (opts.routineId) {
		const scoped = await exerciseHistoryRows(userId, exerciseId, opts, opts.routineId);
		if (scoped.length) return scoped;
	}
	return exerciseHistoryRows(userId, exerciseId, opts, null);
}

/**
 * The latest completed session of each exercise, for the "last time" column. One query for all of them.
 * Prefers the same routine; exercises never done in it fall back to any routine.
 */
export async function previousSessions(
	userId: string,
	exerciseIds: string[],
	opts: { excludeWorkoutId: string; routineId: string | null }
): Promise<Map<string, WorkoutExerciseState['previous']>> {
	const map = new Map<string, WorkoutExerciseState['previous']>(exerciseIds.map((id) => [id, null]));
	if (!exerciseIds.length) return map;

	const latest = (ids: string[], routineId: string | null) =>
		db
			.selectDistinctOn([schema.workoutExercise.exerciseId], {
				exerciseId: schema.workoutExercise.exerciseId,
				weId: schema.workoutExercise.id,
				notes: schema.workoutExercise.notes,
				startedAt: schema.workout.startedAt
			})
			.from(schema.workoutExercise)
			.innerJoin(schema.workout, eq(schema.workout.id, schema.workoutExercise.workoutId))
			.where(
				and(
					eq(schema.workout.userId, userId),
					eq(schema.workout.status, 'completed'),
					ne(schema.workout.id, opts.excludeWorkoutId),
					inArray(schema.workoutExercise.exerciseId, ids),
					...(routineId ? [eq(schema.workout.routineId, routineId)] : [])
				)
			)
			.orderBy(
				asc(schema.workoutExercise.exerciseId),
				desc(schema.workout.startedAt),
				asc(schema.workoutExercise.position)
			);

	const rows = await latest(exerciseIds, opts.routineId);
	if (opts.routineId) {
		const found = new Set(rows.map((r) => r.exerciseId));
		const missing = exerciseIds.filter((id) => !found.has(id));
		if (missing.length) rows.push(...(await latest(missing, null)));
	}

	const { sets, hits } = await loadSetsAndHits(rows.map((r) => r.weId));
	for (const r of rows)
		map.set(r.exerciseId, {
			date: r.startedAt.toISOString(),
			sets: sets.get(r.weId) ?? [],
			hits: hits.get(r.weId) ?? [],
			notes: r.notes
		});
	return map;
}

async function exerciseHistoryRows(
	userId: string,
	exerciseId: string,
	opts: { excludeWorkoutId?: string; limit?: number },
	routineId: string | null
): Promise<Session[]> {
	const conditions = [
		eq(schema.workoutExercise.exerciseId, exerciseId),
		eq(schema.workout.userId, userId),
		eq(schema.workout.status, 'completed')
	];
	if (opts.excludeWorkoutId) conditions.push(ne(schema.workout.id, opts.excludeWorkoutId));
	if (routineId) conditions.push(eq(schema.workout.routineId, routineId));

	const rows = await db
		.select({ we: schema.workoutExercise, w: schema.workout })
		.from(schema.workoutExercise)
		.innerJoin(schema.workout, eq(schema.workout.id, schema.workoutExercise.workoutId))
		.where(and(...conditions))
		.orderBy(desc(schema.workout.startedAt), asc(schema.workoutExercise.position))
		.limit(opts.limit ?? 200);

	const { sets, hits } = await loadSetsAndHits(rows.map((r) => r.we.id));

	const workoutIds = [...new Set(rows.map((r) => r.w.id))];
	const positions = new Map<string, number[]>();
	if (workoutIds.length) {
		const all = await db
			.select({ workoutId: schema.workoutExercise.workoutId, position: schema.workoutExercise.position })
			.from(schema.workoutExercise)
			.where(inArray(schema.workoutExercise.workoutId, workoutIds));
		for (const a of all) positions.set(a.workoutId, [...(positions.get(a.workoutId) ?? []), a.position]);
	}

	return rows.map(({ we, w }) => {
		const s = sets.get(we.id) ?? [];
		const siblings = positions.get(w.id) ?? [];
		return {
			place: siblings.length > 1 ? { index: siblings.filter((p) => p < we.position).length + 1, total: siblings.length } : null,
			workoutExerciseId: we.id,
			workoutId: w.id,
			workoutName: w.name,
			date: w.startedAt.toISOString(),
			rating: exerciseRating(s, we.rating),
			cableHeight: we.cableHeight,
			seatHeight: we.seatHeight,
			support: we.support,
			repRange: we.repRange,
			notes: we.notes,
			sets: s,
			hits: hits.get(we.id) ?? [],
			...summarize(s)
		};
	});
}
