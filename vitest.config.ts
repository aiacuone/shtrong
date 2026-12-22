import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [sveltekit()],
	test: {
		include: ['src/**/*.test.ts'],
		env: { PGLITE_DIR: 'memory://', DATABASE_URL: '' },
		// One in-memory database per test file.
		pool: 'forks',
		// The embedded database sometimes aborts when several start at once, so run files one at a time.
		fileParallelism: false,
		testTimeout: 30000,
		hookTimeout: 60000
	}
});
