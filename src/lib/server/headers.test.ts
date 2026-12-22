import { describe, expect, it } from 'vitest';
import { setSecurityHeaders } from './headers';

describe('setSecurityHeaders', () => {
	it('sets the headers, and HSTS only over https', () => {
		const h = new Headers();
		setSecurityHeaders(h, true);
		expect(h.get('x-content-type-options')).toBe('nosniff');
		expect(h.get('x-frame-options')).toBe('DENY');
		expect(h.get('referrer-policy')).toBeTruthy();
		expect(h.get('strict-transport-security')).toContain('max-age=');
		const plain = new Headers();
		setSecurityHeaders(plain, false);
		expect(plain.get('strict-transport-security')).toBeNull();
	});
});
