import { error, json } from '@sveltejs/kit';
import { requireUser } from '$lib/server/util';
import { OpError, parseOp } from '$lib/server/op-parse';
import { applyOp, getWorkoutState } from '$lib/server/workouts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, params, request, url }) => {
	const user = requireUser(locals);
	if (!request.headers.get('content-type')?.includes('application/json')) error(415, 'Expected JSON');

	const raw = await request.json().catch(() => error(400, 'Invalid JSON'));
	let op;
	try {
		op = parseOp(raw);
	} catch (e) {
		if (e instanceof OpError) error(400, e.message);
		throw e;
	}

	const result = await applyOp(user.id, params.id, op);
	if (result.status === 'discarded') return json({ id: params.id, status: 'discarded' });

	// "Last time" comes from finished workouts, so an edit can't change it: only a newly added exercise needs it.
	// The client asks for this with ?lean, so a tab still running older code keeps getting the full state.
	const lean = url.searchParams.has('lean') && op.op !== 'addExercise' && op.op !== 'replaceExercise';
	const state = await getWorkoutState(user.id, params.id, lean ? { withPrevious: false } : {});
	const body = lean && state ? { ...state, exercises: state.exercises.map(({ previous: _, ...rest }) => rest) } : state;
	return json(body, { headers: { 'cache-control': 'no-store' } });
};
