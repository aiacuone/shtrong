import { error } from '@sveltejs/kit';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { schema } from '../db';
import type { OpResult } from './ops';
import { renumberExercises, type Tx } from './shared';

/** Drop everything not ticked off, then mark the workout completed. */
export async function finishTx(tx: Tx, workoutId: string): Promise<OpResult> {
	const wes = await tx
		.select({ id: schema.workoutExercise.id })
		.from(schema.workoutExercise)
		.where(eq(schema.workoutExercise.workoutId, workoutId));
	const weIds = wes.map((x) => x.id);

	if (weIds.length) {
		await tx
			.delete(schema.setLog)
			.where(and(inArray(schema.setLog.workoutExerciseId, weIds), eq(schema.setLog.completed, false)));

		const apps = await tx
			.select({ id: schema.hitApplication.id })
			.from(schema.hitApplication)
			.where(inArray(schema.hitApplication.workoutExerciseId, weIds));
		if (apps.length) {
			const appIds = apps.map((a) => a.id);
			await tx
				.delete(schema.hitLog)
				.where(and(inArray(schema.hitLog.hitApplicationId, appIds), eq(schema.hitLog.completed, false)));
			await tx
				.delete(schema.hitApplication)
				.where(
					and(
						inArray(schema.hitApplication.id, appIds),
						sql`not exists (select 1 from ${schema.hitLog} where ${schema.hitLog.hitApplicationId} = ${schema.hitApplication.id})`
					)
				);
		}

		await tx
			.delete(schema.workoutExercise)
			.where(
				and(
					eq(schema.workoutExercise.workoutId, workoutId),
					sql`not exists (select 1 from ${schema.setLog} where ${schema.setLog.workoutExerciseId} = ${schema.workoutExercise.id})`,
					sql`not exists (select 1 from ${schema.hitApplication} where ${schema.hitApplication.workoutExerciseId} = ${schema.workoutExercise.id})`
				)
			);
		await renumberExercises(tx, workoutId);
	}

	const [{ n }] = await tx
		.select({ n: sql<number>`count(*)` })
		.from(schema.workoutExercise)
		.where(eq(schema.workoutExercise.workoutId, workoutId));
	if (Number(n) === 0) error(400, 'Complete at least one set before finishing.');

	await tx
		.update(schema.workout)
		.set({
			status: 'completed',
			finishedAt: new Date(),
			restEndsAt: null,
			restTotalSec: null,
			restWeId: null,
			version: sql`${schema.workout.version} + 1`,
			updatedAt: new Date()
		})
		.where(eq(schema.workout.id, workoutId));
	return { status: 'completed' };
}
