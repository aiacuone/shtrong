import { error, json } from '@sveltejs/kit';
import { parseExerciseForm } from '$lib/server/exercises';
import { db, schema } from '$lib/server/db';
import { requireUser } from '$lib/server/util';
import type { RequestHandler } from './$types';

// Creates a library exercise without leaving the page (used by Replace exercise in a workout).
export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireUser(locals);
	const parsed = parseExerciseForm(await request.formData());
	if ('error' in parsed) error(400, parsed.error);
	const [ex] = await db
		.insert(schema.exercise)
		.values({ ...parsed.values, userId: user.id })
		.returning({
			id: schema.exercise.id,
			name: schema.exercise.name,
			muscleGroup: schema.exercise.muscleGroup,
			equipment: schema.exercise.equipment
		});
	return json(ex);
};
