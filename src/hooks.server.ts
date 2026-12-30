import type { Handle } from '@sveltejs/kit/hooks';
import { json, redirect } from '@sveltejs/kit';
import { authConfig, SESSION_COOKIE, verifySessionToken } from '#lib/server/auth.js';

/**
 * Guards the whole `/admin` area server-side (pages, form actions and API
 * endpoints). The login page stays reachable; every other admin request
 * without a valid session is redirected to login (401 for API endpoints).
 * Admin responses also carry a `noindex` header.
 */
export const handle: Handle = async ({ event, resolve }) => {
	const { pathname } = event.url;
	const adminArea = pathname === '/admin' || pathname.startsWith('/admin/');
	event.locals.admin = null;

	if (adminArea) {
		const config = authConfig();
		if (config.configured) {
			const token = event.cookies.get(SESSION_COOKIE);
			if (token) event.locals.admin = verifySessionToken(token, config.sessionSecret);
		}

		if (pathname !== '/admin/login' && !event.locals.admin) {
			if (pathname.startsWith('/admin/api/')) {
				return json({ message: 'Unauthorized' }, { status: 401 });
			}
			const next = encodeURIComponent(pathname + event.url.search);
			return redirect(303, `/admin/login?next=${next}`);
		}
	}

	const response = await resolve(event);
	if (adminArea) {
		response.headers.set('X-Robots-Tag', 'noindex, nofollow');
	}
	return response;
};
