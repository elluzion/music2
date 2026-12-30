import { beforeEach, describe, expect, test } from 'bun:test';
import {
	authConfig,
	checkRateLimit,
	clearFailedLogins,
	createSessionToken,
	hashPassword,
	recordFailedLogin,
	resetRateLimits,
	verifyPassword,
	verifySessionToken
} from './auth.js';

const SECRET = 'test-secret-with-enough-length';

describe('passwords', () => {
	test('hash/verify roundtrip', () => {
		const hash = hashPassword('correct horse battery staple');
		expect(hash.startsWith('scrypt$')).toBe(true);
		expect(verifyPassword('correct horse battery staple', hash)).toBe(true);
		expect(verifyPassword('wrong password', hash)).toBe(false);
		expect(verifyPassword('anything', 'not-a-hash')).toBe(false);
	});
});

describe('authConfig', () => {
	test('fails closed when env vars are missing or malformed', () => {
		expect(authConfig({}).configured).toBe(false);
		expect(authConfig({}).missing).toEqual(['ADMIN_PASSWORD_HASH', 'SESSION_SECRET']);
		expect(authConfig({ ADMIN_PASSWORD_HASH: 'bcrypt$x', SESSION_SECRET: SECRET }).configured).toBe(false);
		expect(authConfig({ ADMIN_PASSWORD_HASH: hashPassword('x'), SESSION_SECRET: 'short' }).configured).toBe(false);
		expect(authConfig({ ADMIN_PASSWORD_HASH: hashPassword('x'), SESSION_SECRET: SECRET }).configured).toBe(true);
	});
});

describe('session tokens', () => {
	test('valid tokens verify and carry an expiry', () => {
		const now = 1_000_000;
		const token = createSessionToken(SECRET, now, 60_000);
		expect(verifySessionToken(token, SECRET, now + 1_000)).toEqual({ exp: now + 60_000 });
	});

	test('expired, tampered or wrong-secret tokens are rejected', () => {
		const now = 1_000_000;
		const token = createSessionToken(SECRET, now, 60_000);
		expect(verifySessionToken(token, SECRET, now + 60_000)).toBeNull();
		expect(verifySessionToken(`${token}x`, SECRET, now)).toBeNull();
		expect(verifySessionToken(token.replace(/^\d+/, '999999999'), SECRET, now)).toBeNull();
		expect(verifySessionToken(token, 'another-secret', now)).toBeNull();
		expect(verifySessionToken('garbage', SECRET, now)).toBeNull();
	});
});

describe('rate limiting', () => {
	beforeEach(() => resetRateLimits());

	test('blocks after five failures and resets after the window', () => {
		const now = 10_000;
		const key = '1.2.3.4';
		for (let attempt = 0; attempt < 5; attempt += 1) {
			expect(checkRateLimit(key, now).allowed).toBe(true);
			recordFailedLogin(key, now);
		}
		const blocked = checkRateLimit(key, now + 1_000);
		expect(blocked.allowed).toBe(false);
		expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
		expect(checkRateLimit(key, now + 15 * 60 * 1000).allowed).toBe(true);
	});

	test('successful login clears failures', () => {
		const key = '5.6.7.8';
		for (let attempt = 0; attempt < 4; attempt += 1) recordFailedLogin(key);
		clearFailedLogins(key);
		expect(checkRateLimit(key).allowed).toBe(true);
	});
});
