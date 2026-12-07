import { error, json } from '@sveltejs/kit';
import { eq } from 'drizzle-orm';
import { db, schema } from '$lib/server/db';
import { getOwnedExercise, parseExerciseForm } from '$lib/server/exercises';
import { requireUser } from '$lib/server/util';
import type { RequestHandler } from './$types';

function view(ex: NonNullable<Awaited<ReturnType<typeof getOwnedExercise>>>) {
	return {
		id: ex.id,
		name: ex.name,
		muscleGroup: ex.muscleGroup,
		equipment: ex.equipment,
		restSec: ex.restSec,
		notes: ex.notes
	};
}

// Reads one exercise for the Edit exercise sheet (opened from a workout or a routine).
export const GET: RequestHandler = async ({ locals, params }) => {
	const user = requireUser(locals);
	const ex = await getOwnedExercise(user.id, params.id);
	if (!ex) error(404, 'Exercise not found');
	return json(view(ex));
};

// Updates one exercise without leaving the page.
export const POST: RequestHandler = async ({ locals, params, request }) => {
	const user = requireUser(locals);
	if (!(await getOwnedExercise(user.id, params.id))) error(404, 'Exercise not found');
	const parsed = parseExerciseForm(await request.formData());
	if ('error' in parsed) error(400, parsed.error);
	await db.update(schema.exercise).set(parsed.values).where(eq(schema.exercise.id, params.id));
	const ex = await getOwnedExercise(user.id, params.id);
	return json(view(ex!));
};
