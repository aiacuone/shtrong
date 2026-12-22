import { describe, expect, it } from 'vitest';
import { OpError, parseOp } from './op-parse';

const bad = (v: unknown) => expect(() => parseOp(v)).toThrow(OpError);

describe('parseOp', () => {
	it('accepts the ops the app sends', () => {
		expect(parseOp({ op: 'finish' })).toEqual({ op: 'finish' });
		expect(parseOp({ op: 'addSet', weId: 'a' })).toEqual({ op: 'addSet', weId: 'a' });
		expect(parseOp({ op: 'moveExercise', weId: 'a', dir: 'up' })).toEqual({ op: 'moveExercise', weId: 'a', dir: 'up' });
		expect(parseOp({ op: 'rename', name: 'Push', notes: null })).toEqual({ op: 'rename', name: 'Push', notes: null });
		expect(parseOp({ op: 'rename', name: 'Push' })).toEqual({ op: 'rename', name: 'Push' });
		expect(parseOp({ op: 'updateSet', setId: 's', patch: { weightKg: '52.5', reps: 8, completed: true, type: 'warmup' } })).toEqual({
			op: 'updateSet',
			setId: 's',
			patch: { weightKg: 52.5, reps: 8, completed: true, type: 'warmup' }
		});
		expect(parseOp({ op: 'updateSet', setId: 's', patch: { weightKg: '' } })).toMatchObject({ patch: { weightKg: null } });
		expect(parseOp({ op: 'setRest', weId: 'a', seconds: null })).toEqual({ op: 'setRest', weId: 'a', seconds: null });
		expect(parseOp({ op: 'adjustRest', delta: -15 })).toEqual({ op: 'adjustRest', delta: -15 });
		expect(parseOp({ op: 'updateHitLog', logId: 'l', patch: { data: { exerciseName: 'Curl' } } })).toBeTruthy();
	});

	it('rejects what is not an object or has no known op', () => {
		for (const v of [null, undefined, 'finish', 5, [], {}, { op: 5 }, { op: 'nope' }, { op: '__proto__' }]) bad(v);
	});

	it('rejects missing, wrongly typed or oversized fields instead of fixing them', () => {
		bad({ op: 'addSet' });
		bad({ op: 'addSet', weId: 5 });
		bad({ op: 'addSet', weId: '' });
		bad({ op: 'addSet', weId: 'x'.repeat(65) });
		bad({ op: 'moveExercise', weId: 'a', dir: 'sideways' });
		bad({ op: 'rename', name: { $ne: 1 } });
		bad({ op: 'rename', name: 'x'.repeat(5000) });
		bad({ op: 'startRest', weId: 'a', seconds: 'soon' });
		bad({ op: 'startRest', weId: 'a', seconds: null });
		bad({ op: 'adjustRest', delta: Infinity });
	});

	it('rejects unknown extra fields', () => {
		bad({ op: 'finish', extra: 1 });
		bad({ op: 'addSet', weId: 'a', userId: 'someone-else' });
		bad({ op: 'updateSet', setId: 's', patch: { weightKg: 5, userId: 'x' } });
		bad({ op: 'updateSet', setId: 's', patch: { type: 'huge' } });
		bad({ op: 'updateSet', setId: 's', patch: [] });
		bad({ op: 'updateSet', setId: 's', patch: { completed: 'yes' } });
		bad({ op: 'updateHitLog', logId: 'l', patch: { data: { evil: 1 } } });
	});
});
