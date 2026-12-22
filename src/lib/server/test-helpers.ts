// Only imported by tests. Each test file gets its own in-memory database (see vitest.config.ts).
import { signInGoogleUser } from './auth';

let n = 0;

/** Sign up a fresh user the same way a first Google sign-in does. */
export async function newUser(name = 'Tester') {
	n++;
	const { id } = await signInGoogleUser({
		sub: `sub-${n}-${crypto.randomUUID()}`,
		email: `user${n}-${crypto.randomUUID()}@example.test`,
		name: `${name} ${n}`
	});
	return id;
}
