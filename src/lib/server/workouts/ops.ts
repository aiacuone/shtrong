import type { HitLogData, SetType } from '$lib/types';
import type { schema } from '../db';
import type { getPrefs } from '../util';
import type { Tx } from './shared';

type SetPatch = Partial<{
	weightKg: number | null;
	reps: number | null;
	rating: number | null;
	completed: boolean;
	type: SetType;
}>;
type ExercisePatch = Partial<{
	cableHeight: string | null;
	seatHeight: string | null;
	support: string | null;
	repRange: string | null;
	rating: number | null;
	notes: string | null;
	exerciseNotes: string | null;
}>;
type HitLogPatch = Partial<{
	weightKg: number | null;
	reps: number | null;
	durationSec: number | null;
	restSec: number | null;
	completed: boolean;
	data: HitLogData;
}>;

export type Op =
	| { op: 'rename'; name: string; notes?: string | null }
	| { op: 'addExercise'; exerciseId: string }
	| { op: 'removeExercise'; weId: string }
	| { op: 'replaceExercise'; weId: string; exerciseId: string }
	| { op: 'moveExercise'; weId: string; dir: 'up' | 'down' }
	| { op: 'updateExercise'; weId: string; patch: ExercisePatch }
	| { op: 'addSet'; weId: string }
	| { op: 'removeSet'; setId: string }
	| { op: 'updateSet'; setId: string; patch: SetPatch }
	| { op: 'addHit'; weId: string; methodKey: string }
	| { op: 'removeHit'; hitId: string }
	| { op: 'updateHit'; hitId: string; notes: string | null }
	| { op: 'addHitLog'; hitId: string }
	| { op: 'removeHitLog'; logId: string }
	| { op: 'updateHitLog'; logId: string; patch: HitLogPatch }
	| { op: 'setRest'; weId: string; seconds: number | null }
	| { op: 'startRest'; weId: string; seconds: number }
	| { op: 'adjustRest'; delta: number }
	| { op: 'stopRest' }
	| { op: 'finish' }
	| { op: 'discard' };

export type OpResult = { status: 'in_progress' | 'completed' | 'discarded' };

/** What every op handler gets: the locked workout, and `bump` to collect changes to its row. */
export type OpContext = {
	tx: Tx;
	userId: string;
	workout: typeof schema.workout.$inferSelect;
	prefs: Awaited<ReturnType<typeof getPrefs>>;
	bump: Partial<typeof schema.workout.$inferInsert>;
};

/** The ops named `K`, so each handler file only sees its own. */
export type OpOf<K extends Op['op']> = Extract<Op, { op: K }>;
