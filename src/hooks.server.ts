import { error, redirect, type Handle } from '@sveltejs/kit';
import { setSecurityHeaders } from '$lib/server/headers';
import { SESSION_COOKIE, clearSessionCookie, setSessionCookie, validateSession } from '$lib/server/auth';

const PUBLIC_PATHS = ['/login', '/login/google', '/login/google/callback'];

export const handle: Handle = async ({ event, resolve }) => {
	const token = event.cookies.get(SESSION_COOKIE);
	event.locals.user = null;

	if (token) {
		const result = await validateSession(token);
		if (result) {
			event.locals.user = result.user;
			setSessionCookie(event.cookies, token, result.expiresAt, event.url.protocol === 'https:');
		} else {
			clearSessionCookie(event.cookies);
		}
	}

	const path = event.url.pathname;
	const isPublic =
		PUBLIC_PATHS.includes(path) ||
		path === '/preview' ||
		path.startsWith('/preview/') ||
		path.startsWith('/_app/') ||
		/\.(png|svg|ico|webmanifest|js|css|woff2?)$/.test(path);

	if (!event.locals.user && !isPublic) {
		if (path.startsWith('/api/')) error(401, 'Not signed in');
		redirect(303, '/login');
	}

	const response = await resolve(event);
	setSecurityHeaders(response.headers, event.url.protocol === 'https:');
	return response;
};
