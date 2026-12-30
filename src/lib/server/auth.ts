/**
 * Single-admin authentication for the admin panel (issue #29).
 *
 * No user table: credentials come from server-only environment variables.
 * `ADMIN_PASSWORD_HASH` is a `scrypt$<saltHex>$<hashHex>` string produced by
 * `bun scripts/hash-password.ts`; `SESSION_SECRET` signs session cookies.
 * Missing either variable fails closed (admin stays locked, public site keeps
 * working — the site itself requires no env vars).
 */

import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export const SESSION_COOKIE = 'admin_session';
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_SALT_BYTES = 16;
const MAX_FAILED_ATTEMPTS = 5;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;

export type AuthConfig = {
	configured: boolean;
	passwordHash: string;
	sessionSecret: string;
	missing: string[];
};

export type SessionInfo = { exp: number };

export function hashPassword(
	password: string,
	saltHex: string = randomBytes(SCRYPT_SALT_BYTES).toString('hex')
): string {
	const hash = scryptSync(password, saltHex, SCRYPT_KEY_LENGTH).toString('hex');
	return `scrypt$${saltHex}$${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
	const parts = stored.split('$');
	if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
	const [, saltHex, expectedHex] = parts;
	if (!/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(expectedHex)) return false;

	const expected = Buffer.from(expectedHex, 'hex');
	const actual = scryptSync(password, saltHex, expected.length);
	return expected.length > 0 && expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function authConfig(env: Record<string, string | undefined> = process.env): AuthConfig {
	const passwordHash = env.ADMIN_PASSWORD_HASH?.trim() ?? '';
	const sessionSecret = env.SESSION_SECRET?.trim() ?? '';
	const missing: string[] = [];
	if (!passwordHash) missing.push('ADMIN_PASSWORD_HASH');
	else if (!/^scrypt\$[0-9a-f]+\$[0-9a-f]+$/i.test(passwordHash)) missing.push('ADMIN_PASSWORD_HASH (invalid format)');
	if (!sessionSecret) missing.push('SESSION_SECRET');
	else if (sessionSecret.length < 16) missing.push('SESSION_SECRET (must be at least 16 characters)');
	return { configured: missing.length === 0, passwordHash, sessionSecret, missing };
}

function sign(payload: string, secret: string): string {
	return createHmac('sha256', secret).update(payload).digest('base64url');
}

/** Issues a signed, expiring session token; a fresh token on each login. */
export function createSessionToken(secret: string, now: number = Date.now(), ttlMs: number = SESSION_TTL_MS): string {
	const exp = now + ttlMs;
	const payload = String(exp);
	return `${payload}.${sign(payload, secret)}`;
}

/** Returns the session info when the token is authentic and unexpired. */
export function verifySessionToken(token: string, secret: string, now: number = Date.now()): SessionInfo | null {
	const dot = token.indexOf('.');
	if (dot <= 0 || dot !== token.lastIndexOf('.')) return null;
	const payload = token.slice(0, dot);
	const signature = token.slice(dot + 1);
	if (!/^\d+$/.test(payload)) return null;

	const expected = Buffer.from(sign(payload, secret));
	const actual = Buffer.from(signature);
	if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

	const exp = Number(payload);
	if (!Number.isFinite(exp) || exp <= now) return null;
	return { exp };
}

type AttemptState = { failures: number; resetAt: number };

const attempts = new Map<string, AttemptState>();

export type RateLimitStatus = { allowed: boolean; retryAfterSeconds: number };

/** In-memory throttle per client key (IP): 5 failed logins per 15 minutes. */
export function checkRateLimit(key: string, now: number = Date.now()): RateLimitStatus {
	const state = attempts.get(key);
	if (!state || state.resetAt <= now) return { allowed: true, retryAfterSeconds: 0 };
	if (state.failures < MAX_FAILED_ATTEMPTS) return { allowed: true, retryAfterSeconds: 0 };
	return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((state.resetAt - now) / 1000)) };
}

export function recordFailedLogin(key: string, now: number = Date.now()): void {
	const existing = attempts.get(key);
	if (!existing || existing.resetAt <= now) {
		attempts.set(key, { failures: 1, resetAt: now + ATTEMPT_WINDOW_MS });
		return;
	}
	existing.failures += 1;
}

export function clearFailedLogins(key: string): void {
	attempts.delete(key);
}

/** Test helper: forget all rate-limit state. */
export function resetRateLimits(): void {
	attempts.clear();
}
