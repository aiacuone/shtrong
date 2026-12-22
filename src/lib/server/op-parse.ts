import type { Op } from './workouts';

/** Thrown for a payload that is not a well-formed workout op. The route turns it into a 400. */
export class OpError extends Error {}

const MAX_ID = 64;
const MAX_TEXT = 4000;

type Obj = Record<string, unknown>;

function obj(v: unknown, what: string): Obj {
	if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new OpError(`${what} must be an object`);
	return v as Obj;
}

function id(o: Obj, key: string): string {
	const v = o[key];
	if (typeof v !== 'string' || v.length === 0 || v.length > MAX_ID) throw new OpError(`Bad ${key}`);
	return v;
}

function str(v: unknown, key: string): string {
	if (typeof v !== 'string' || v.length > MAX_TEXT) throw new OpError(`Bad ${key}`);
	return v;
}

function strOrNull(v: unknown, key: string): string | null {
	return v === null ? null : str(v, key);
}

/** The client sends numbers, or the raw text of an input; empty text means "cleared". */
function numLike(v: unknown, key: string): number | null {
	if (v === null || v === '') return null;
	if (typeof v === 'number' && Number.isFinite(v)) return v;
	if (typeof v === 'string' && v.length <= 32 && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v);
	throw new OpError(`Bad ${key}`);
}

function bool(v: unknown, key: string): boolean {
	if (typeof v !== 'boolean') throw new OpError(`Bad ${key}`);
	return v;
}

/** Only keys named in `fields` are allowed; anything else is rejected, not dropped. */
function patch(v: unknown, fields: Record<string, (v: unknown, key: string) => unknown>): any {
	const p = obj(v, 'patch');
	const out: Obj = {};
	for (const key of Object.keys(p)) {
		const check = fields[key];
		if (!check) throw new OpError(`Unknown patch field ${key}`);
		out[key] = check(p[key], key);
	}
	return out;
}

const setType = (v: unknown, key: string) => {
	if (v !== 'normal' && v !== 'warmup' && v !== 'failure') throw new OpError(`Bad ${key}`);
	return v;
};

const hitData = (v: unknown, key: string) => {
	const d = obj(v, key);
	for (const k of Object.keys(d)) if (k !== 'exerciseId' && k !== 'exerciseName') throw new OpError(`Unknown ${key} field ${k}`);
	const out: Obj = {};
	if (d.exerciseId !== undefined) out.exerciseId = str(d.exerciseId, 'exerciseId');
	if (d.exerciseName !== undefined) out.exerciseName = str(d.exerciseName, 'exerciseName');
	return out;
};

const SET_FIELDS = { weightKg: numLike, reps: numLike, rating: numLike, completed: bool, type: setType };
const EXERCISE_FIELDS = {
	cableHeight: strOrNull,
	seatHeight: strOrNull,
	support: strOrNull,
	repRange: strOrNull,
	rating: numLike,
	notes: strOrNull,
	exerciseNotes: strOrNull
};
const HIT_LOG_FIELDS = {
	weightKg: numLike,
	reps: numLike,
	durationSec: numLike,
	restSec: numLike,
	completed: bool,
	data: hitData
};

/** Validate an untrusted request body into an Op, or throw OpError. */
export function parseOp(raw: unknown): Op {
	const o = obj(raw, 'Body');
	const kind = o.op;
	if (typeof kind !== 'string') throw new OpError('Missing op');
	const only = (...keys: string[]) => {
		for (const k of Object.keys(o)) if (k !== 'op' && !keys.includes(k)) throw new OpError(`Unknown field ${k}`);
	};

	switch (kind) {
		case 'rename': {
			only('name', 'notes');
			const op: Extract<Op, { op: 'rename' }> = { op: 'rename', name: str(o.name, 'name') };
			if ('notes' in o) op.notes = strOrNull(o.notes, 'notes');
			return op;
		}
		case 'addExercise':
			only('exerciseId');
			return { op: kind, exerciseId: id(o, 'exerciseId') };
		case 'removeExercise':
			only('weId');
			return { op: kind, weId: id(o, 'weId') };
		case 'replaceExercise':
			only('weId', 'exerciseId');
			return { op: kind, weId: id(o, 'weId'), exerciseId: id(o, 'exerciseId') };
		case 'moveExercise':
			only('weId', 'dir');
			if (o.dir !== 'up' && o.dir !== 'down') throw new OpError('Bad dir');
			return { op: kind, weId: id(o, 'weId'), dir: o.dir };
		case 'updateExercise':
			only('weId', 'patch');
			return { op: kind, weId: id(o, 'weId'), patch: patch(o.patch, EXERCISE_FIELDS) };
		case 'addSet':
			only('weId');
			return { op: kind, weId: id(o, 'weId') };
		case 'removeSet':
			only('setId');
			return { op: kind, setId: id(o, 'setId') };
		case 'updateSet':
			only('setId', 'patch');
			return { op: kind, setId: id(o, 'setId'), patch: patch(o.patch, SET_FIELDS) };
		case 'addHit':
			only('weId', 'methodKey');
			return { op: kind, weId: id(o, 'weId'), methodKey: id(o, 'methodKey') };
		case 'removeHit':
			only('hitId');
			return { op: kind, hitId: id(o, 'hitId') };
		case 'updateHit':
			only('hitId', 'notes');
			return { op: kind, hitId: id(o, 'hitId'), notes: strOrNull(o.notes, 'notes') };
		case 'addHitLog':
			only('hitId');
			return { op: kind, hitId: id(o, 'hitId') };
		case 'removeHitLog':
			only('logId');
			return { op: kind, logId: id(o, 'logId') };
		case 'updateHitLog':
			only('logId', 'patch');
			return { op: kind, logId: id(o, 'logId'), patch: patch(o.patch, HIT_LOG_FIELDS) };
		case 'setRest':
			only('weId', 'seconds');
			return { op: kind, weId: id(o, 'weId'), seconds: o.seconds === null ? null : (numLike(o.seconds, 'seconds') ?? bad('seconds')) };
		case 'startRest':
			only('weId', 'seconds');
			return { op: kind, weId: id(o, 'weId'), seconds: numLike(o.seconds, 'seconds') ?? bad('seconds') };
		case 'adjustRest':
			only('delta');
			return { op: kind, delta: numLike(o.delta, 'delta') ?? bad('delta') };
		case 'stopRest':
		case 'finish':
		case 'discard':
			only();
			return { op: kind };
		default:
			throw new OpError('Unknown op');
	}
}

function bad(key: string): never {
	throw new OpError(`Bad ${key}`);
}
