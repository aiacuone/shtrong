import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { listRoutines } from '$lib/server/routines';
import { requireUser } from '$lib/server/util';
import { listCompletedWorkouts } from '$lib/server/workout-list';
import type { Actions, PageServerLoad } from './$types';

const QUICK_START_MAX = 4;
const RECENT_MAX = 3;
/** The stats tile counts over at most this many of the latest workouts. */
const STATS_MAX = 60;

export const load: PageServerLoad = async ({ locals }) => {
	const user = requireUser(locals);
	const [recent, starts, routines, [latestBf], [latestWeight]] = await Promise.all([
		listCompletedWorkouts(user.id, RECENT_MAX),
		db
			.select({ startedAt: schema.workout.startedAt })
			.from(schema.workout)
			.where(and(eq(schema.workout.userId, user.id), eq(schema.workout.status, 'completed')))
			.orderBy(desc(schema.workout.startedAt))
			.limit(STATS_MAX),
		listRoutines(user.id),
		db
			.select({
				measuredOn: schema.bodyMeasurement.measuredOn,
				bodyFatPct: schema.bodyMeasurement.bodyFatPct
			})
			.from(schema.bodyMeasurement)
			.where(and(eq(schema.bodyMeasurement.userId, user.id), isNotNull(schema.bodyMeasurement.bodyFatPct)))
			.orderBy(desc(schema.bodyMeasurement.measuredOn), desc(schema.bodyMeasurement.createdAt))
			.limit(1),
		db
			.select({
				measuredOn: schema.bodyMeasurement.measuredOn,
				weightKg: schema.bodyMeasurement.weightKg
			})
			.from(schema.bodyMeasurement)
			.where(and(eq(schema.bodyMeasurement.userId, user.id), isNotNull(schema.bodyMeasurement.weightKg)))
			.orderBy(desc(schema.bodyMeasurement.measuredOn), desc(schema.bodyMeasurement.createdAt))
			.limit(1)
	]);

	const WEEK = 7 * 24 * 3600 * 1000;
	const now = Date.now();
	const times = starts.map((w) => w.startedAt.getTime());
	const weeks: number[] = [];
	for (let i = 7; i >= 0; i--) {
		const end = now - i * WEEK;
		weeks.push(times.filter((t) => t > end - WEEK && t <= end).length);
	}

	return {
		recent,
		routines: [
			...routines
				.filter((r) => r.quickStartPos != null)
				.sort((a, b) => (a.quickStartPos ?? 0) - (b.quickStartPos ?? 0)),
			...routines.filter((r) => r.quickStartPos == null)
		].slice(0, QUICK_START_MAX),
		quickStart: routines
			.map((r) => ({ id: r.id, name: r.name, pos: r.quickStartPos }))
			.sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9)),
		latestBf: latestBf ?? null,
		latestWeight: latestWeight ?? null,
		stats: {
			thisWeek: times.filter((t) => t > now - WEEK).length,
			total: times.length,
			weeks
		}
	};
};

export const actions: Actions = {
	quickStart: async ({ locals, request }) => {
		const user = requireUser(locals);
		const ids = [...new Set((await request.formData()).getAll('id').map(String))].slice(0, QUICK_START_MAX);
		const mine = await db
			.select({ id: schema.routine.id })
			.from(schema.routine)
			.where(eq(schema.routine.userId, user.id));
		const owned = new Set(mine.map((r) => r.id));
		await db.update(schema.routine).set({ quickStartPos: null }).where(eq(schema.routine.userId, user.id));
		await Promise.all(
			ids
				.filter((id) => owned.has(id))
				.map((id, i) =>
					db
						.update(schema.routine)
						.set({ quickStartPos: i })
						.where(and(eq(schema.routine.id, id), eq(schema.routine.userId, user.id)))
				)
		);
	}
};
