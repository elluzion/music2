import {
	authConfig,
	checkRateLimit,
	clearFailedLogins,
	createSessionToken,
	recordFailedLogin,
	SESSION_COOKIE,
	SESSION_TTL_MS,
	verifyPassword
} from '#lib/server/auth.js';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

function safeNext(next: string | null | undefined): string | null {
	if (!next) return null;
	if (next === '/admin' || next.startsWith('/admin/') || next.startsWith('/admin?')) return next;
	return null;
}

function clientKey(request: Request, getClientAddress: () => string): string {
	try {
		return getClientAddress();
	} catch {
		return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
	}
}

function isSecureRequest(request: Request, url: URL): boolean {
	return url.protocol === 'https:' || request.headers.get('x-forwarded-proto') === 'https';
}

export const load: PageServerLoad = ({ locals, url }) => {
	const next = safeNext(url.searchParams.get('next')) ?? '/admin';
	if (locals.admin) redirect(303, next);
	const config = authConfig();
	return { configured: config.configured, missing: config.missing, next };
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		const config = authConfig();
		if (!config.configured) {
			return fail(503, {
				message: `Admin login is not configured. Set ${config.missing.join(' and ')} on the server.`
			});
		}

		const key = clientKey(request, getClientAddress);
		const limit = checkRateLimit(key);
		if (!limit.allowed) {
			return fail(429, { message: `Too many failed attempts. Try again in ${limit.retryAfterSeconds} seconds.` });
		}

		const form = await request.formData();
		const password = String(form.get('password') ?? '');
		if (!password || !verifyPassword(password, config.passwordHash)) {
			recordFailedLogin(key);
			return fail(401, { message: 'Invalid credentials.' });
		}

		clearFailedLogins(key);
		cookies.set(SESSION_COOKIE, createSessionToken(config.sessionSecret), {
			path: '/',
			httpOnly: true,
			secure: isSecureRequest(request, url),
			sameSite: 'lax',
			maxAge: Math.floor(SESSION_TTL_MS / 1000)
		});
		redirect(303, safeNext(String(form.get('next') ?? '')) ?? '/admin');
	}
};
