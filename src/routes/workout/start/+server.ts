import { redirect } from '@sveltejs/kit';
import { requireUser } from '$lib/server/util';
import { startWorkout } from '$lib/server/workouts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, request }) => {
	const user = requireUser(locals);
	const form = await request.formData();
	const routineId = form.get('routineId');
	const variants = new Set(form.getAll('variant').filter((v): v is string => typeof v === 'string'));
	await startWorkout(user.id, typeof routineId === 'string' && routineId ? routineId : null, variants);
	redirect(303, '/workout/active');
};
