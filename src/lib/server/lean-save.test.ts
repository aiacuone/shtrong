import { describe, expect, it, vi } from 'vitest';
import { WorkoutSession } from '$lib/workout/session.svelte';
import { POST } from '../../routes/api/workouts/[id]/ops/+server';
import { listExercises } from './exercises';
import { newUser } from './test-helpers';
import { applyOp, getWorkoutState, startWorkout } from './workouts';

async function call(userId: string, id: string, op: unknown, query = '?lean=1') {
	const url = new URL(`http://localhost/api/workouts/${id}/ops${query}`);
	const request = new Request(url, {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: typeof op === 'string' ? op : JSON.stringify(op)
	});
	return POST({ locals: { user: { id: userId } }, params: { id }, request, url } as unknown as Parameters<typeof POST>[0]);
}

/** A finished workout with one exercise at 40 kg, then a new one in progress with the same exercise. */
async function secondSession() {
	const user = await newUser();
	const [ex, other] = await listExercises(user);
	const first = await startWorkout(user, null);
	await applyOp(user, first, { op: 'addExercise', exerciseId: ex.id });
	const set = (await getWorkoutState(user, first))!.exercises[0].sets[0];
	await applyOp(user, first, { op: 'updateSet', setId: set.id, patch: { weightKg: 40, reps: 10, completed: true } });
	await applyOp(user, first, { op: 'finish' });
	const wid = await startWorkout(user, null);
	await applyOp(user, wid, { op: 'addExercise', exerciseId: ex.id });
	return { user, wid, other };
}

describe('workout save response', () => {
	it('leaves "last time" out of edits, but sends it for new exercises and older clients', async () => {
		const { user, wid, other } = await secondSession();
		const state = (await getWorkoutState(user, wid))!;
		expect(state.exercises[0].previous?.sets[0].weightKg).toBe(40);
		const op = { op: 'updateSet', setId: state.exercises[0].sets[0].id, patch: { reps: 9 } };

		const lean = await (await call(user, wid, op)).json();
		expect(lean.exercises[0]).not.toHaveProperty('previous');
		const full = await (await call(user, wid, op, '')).json();
		expect(full.exercises[0].previous.sets[0].weightKg).toBe(40);
		const added = await (await call(user, wid, { op: 'addExercise', exerciseId: other.id })).json();
		expect(added.exercises.map((e: { previous: unknown }) => e.previous !== undefined)).toEqual([true, true]);
	});

	it('rejects malformed bodies with a 400', async () => {
		const { user, wid } = await secondSession();
		await expect(call(user, wid, '{nope')).rejects.toMatchObject({ status: 400 });
		await expect(call(user, wid, { op: 'finish', extra: 1 })).rejects.toMatchObject({ status: 400 });
	});

	it('keeps "last time" on screen after a save', async () => {
		const { user, wid } = await secondSession();
		const session = new WorkoutSession((await getWorkoutState(user, wid))!, () => {});
		vi.stubGlobal('fetch', (path: string, init: RequestInit) =>
			call(user, wid, String(init.body), new URL(path, 'http://localhost').search)
		);
		await session.send({ op: 'updateSet', setId: session.state.exercises[0].sets[0].id, patch: { reps: 7 } });
		vi.unstubAllGlobals();
		expect(session.error).toBeNull();
		expect(session.state.exercises[0].sets[0].reps).toBe(7);
		expect(session.state.exercises[0].previous?.sets[0].weightKg).toBe(40);
	});
});
