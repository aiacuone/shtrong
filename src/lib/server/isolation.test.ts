import { describe, expect, it } from 'vitest';
import { db, schema } from './db';
import { loadHistoryExport } from './history-export';
import { exerciseHistory } from './history';
import { getOwnedExercise, listExercises } from './exercises';
import { newUser } from './test-helpers';
import { listCompletedWorkouts } from './workout-list';
import { applyOp, getOwnedWorkout, getWorkoutState, startWorkout } from './workouts';
import { getOwnedRoutine } from './routines';
import { and, eq } from 'drizzle-orm';

/** Rule from apps/CLAUDE.md: one signed-in user must never see or change another's data. */
describe('one user cannot reach another user\'s data', () => {
	it('keeps workouts, exercises and history private', async () => {
		const alice = await newUser('Alice');
		const bob = await newUser('Bob');

		const [aliceEx] = await listExercises(alice);
		const [bobEx] = await listExercises(bob);
		expect(aliceEx.id).not.toBe(bobEx.id);

		// Alice logs and finishes a workout.
		const wid = await startWorkout(alice, null);
		await applyOp(alice, wid, { op: 'addExercise', exerciseId: aliceEx.id });
		const state = await getWorkoutState(alice, wid);
		const set = state!.exercises[0].sets[0];
		await applyOp(alice, wid, { op: 'updateSet', setId: set.id, patch: { weightKg: 50, reps: 8, completed: true } });
		await applyOp(alice, wid, { op: 'finish' });

		// Bob can't read it any way the server offers.
		expect(await getOwnedWorkout(bob, wid)).toBeNull();
		expect(await getWorkoutState(bob, wid)).toBeNull();
		expect(await getOwnedExercise(bob, aliceEx.id)).toBeNull();
		expect(await getOwnedRoutine(bob, crypto.randomUUID())).toBeNull();
		expect(await listCompletedWorkouts(bob)).toEqual([]);
		expect(await loadHistoryExport(bob)).toEqual([]);
		expect(await exerciseHistory(bob, aliceEx.id)).toEqual([]);
		expect((await listExercises(bob)).some((e) => e.id === aliceEx.id)).toBe(false);

		// Alice still sees her own.
		expect(await listCompletedWorkouts(alice)).toHaveLength(1);
		expect(await loadHistoryExport(alice)).toHaveLength(1);
	});

	it('refuses ops on, and exercises from, another user\'s workout', async () => {
		const alice = await newUser('Alice');
		const bob = await newUser('Bob');
		const [aliceEx] = await listExercises(alice);
		const [bobEx] = await listExercises(bob);

		const wid = await startWorkout(alice, null);
		await applyOp(alice, wid, { op: 'addExercise', exerciseId: aliceEx.id });
		const we = (await getWorkoutState(alice, wid))!.exercises[0];

		// Bob cannot change Alice's workout.
		await expect(applyOp(bob, wid, { op: 'addSet', weId: we.id })).rejects.toMatchObject({ status: 404 });
		await expect(applyOp(bob, wid, { op: 'discard' })).rejects.toMatchObject({ status: 404 });
		// Alice cannot pull Bob's exercise into her workout.
		await expect(applyOp(alice, wid, { op: 'addExercise', exerciseId: bobEx.id })).rejects.toMatchObject({ status: 400 });
		await expect(applyOp(alice, wid, { op: 'replaceExercise', weId: we.id, exerciseId: bobEx.id })).rejects.toMatchObject({
			status: 400
		});

		// Nothing of Alice's was touched.
		expect((await getWorkoutState(alice, wid))!.exercises).toHaveLength(1);
	});

	it('refuses ops on a set that belongs to another workout of the same user', async () => {
		const alice = await newUser('Alice');
		const [ex] = await listExercises(alice);
		const w1 = await startWorkout(alice, null);
		await applyOp(alice, w1, { op: 'addExercise', exerciseId: ex.id });
		const set = (await getWorkoutState(alice, w1))!.exercises[0].sets[0];
		await applyOp(alice, w1, { op: 'updateSet', setId: set.id, patch: { weightKg: 20, reps: 5, completed: true } });
		await applyOp(alice, w1, { op: 'finish' });

		const w2 = await startWorkout(alice, null);
		await expect(applyOp(alice, w2, { op: 'removeSet', setId: set.id })).rejects.toMatchObject({ status: 404 });
	});
});

describe('starter exercises', () => {
	it('are added once at sign-up and never again', async () => {
		const sub = `sub-${crypto.randomUUID()}`;
		const profile = { sub, email: `${sub}@example.test`, name: 'Starter' };
		const first = await import('./auth').then((m) => m.signInGoogleUser(profile));
		expect(first.created).toBe(true);
		const seeded = await listExercises(first.id);
		expect(seeded.length).toBeGreaterThan(10);

		// Delete one and rename another, then sign in again (as every new session does).
		const [gone, renamed] = seeded;
		await db.delete(schema.exercise).where(and(eq(schema.exercise.id, gone.id), eq(schema.exercise.userId, first.id)));
		await db
			.update(schema.exercise)
			.set({ name: 'My own name' })
			.where(and(eq(schema.exercise.id, renamed.id), eq(schema.exercise.userId, first.id)));

		const second = await import('./auth').then((m) => m.signInGoogleUser(profile));
		expect(second).toEqual({ id: first.id, created: false });
		// Loading a page (the root layout runs on every one) must not add them back either.
		const { load } = await import('../../routes/+layout.server');
		await load({ locals: { user: { id: first.id } } } as unknown as Parameters<typeof load>[0]);
		const after = await listExercises(first.id);
		expect(after).toHaveLength(seeded.length - 1);
		expect(after.some((e) => e.name === gone.name)).toBe(false);
		expect(after.some((e) => e.name === renamed.name)).toBe(false);
	});
});
