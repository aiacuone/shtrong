import { describe, expect, it } from 'vitest';
import { listExercises } from './exercises';
import { newUser } from './test-helpers';
import { applyOp, getWorkoutState, startWorkout } from './workouts';

describe('saving a workout', () => {
	it('records sets, bumps the version, and keeps the data after finishing', async () => {
		const user = await newUser();
		const [ex] = await listExercises(user);
		const wid = await startWorkout(user, null);
		// Starting again resumes the same workout.
		expect(await startWorkout(user, null)).toBe(wid);

		await applyOp(user, wid, { op: 'addExercise', exerciseId: ex.id });
		let state = (await getWorkoutState(user, wid))!;
		const v1 = state.version;
		const we = state.exercises[0];
		expect(we.sets.length).toBeGreaterThan(0);

		await applyOp(user, wid, { op: 'updateSet', setId: we.sets[0].id, patch: { weightKg: 60.5, reps: 8, completed: true } });
		state = (await getWorkoutState(user, wid))!;
		expect(state.version).toBeGreaterThan(v1);
		expect(state.exercises[0].sets[0]).toMatchObject({ weightKg: 60.5, reps: 8, completed: true });
		expect(state.restEndsAt).not.toBeNull();

		expect(await applyOp(user, wid, { op: 'finish' })).toEqual({ status: 'completed' });
		const done = (await getWorkoutState(user, wid))!;
		expect(done.status).toBe('completed');
		expect(done.exercises[0].sets[0].reps).toBe(8);
		// A finished workout can no longer be edited.
		await expect(applyOp(user, wid, { op: 'addSet', weId: we.id })).rejects.toMatchObject({ status: 409 });
	});

	it('clamps out-of-range numbers', async () => {
		const user = await newUser();
		const [ex] = await listExercises(user);
		const wid = await startWorkout(user, null);
		await applyOp(user, wid, { op: 'addExercise', exerciseId: ex.id });
		const we = (await getWorkoutState(user, wid))!.exercises[0];
		await applyOp(user, wid, { op: 'updateSet', setId: we.sets[0].id, patch: { weightKg: 99999, reps: -5 } });
		const set = (await getWorkoutState(user, wid))!.exercises[0].sets[0];
		expect(set.weightKg).toBe(2000);
		expect(set.reps).toBe(0);
	});

	it('discarding removes the workout', async () => {
		const user = await newUser();
		const wid = await startWorkout(user, null);
		expect(await applyOp(user, wid, { op: 'discard' })).toEqual({ status: 'discarded' });
		expect(await getWorkoutState(user, wid)).toBeNull();
	});
});
