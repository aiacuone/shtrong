import { error, json } from '@sveltejs/kit';
import { requireUser } from '$lib/server/util';
import { OpError, parseOp } from '$lib/server/op-parse';
import { applyOp, getWorkoutState } from '$lib/server/workouts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ locals, params, request }) => {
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

	const state = await getWorkoutState(user.id, params.id);
	return json(state, { headers: { 'cache-control': 'no-store' } });
};
