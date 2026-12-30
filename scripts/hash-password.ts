/**
 * Prints an ADMIN_PASSWORD_HASH value for the admin panel (issue #29).
 *
 * Usage: bun scripts/hash-password.ts <password>
 * Then set ADMIN_PASSWORD_HASH to the output and SESSION_SECRET to a long
 * random string (e.g. `openssl rand -hex 32`).
 */

import { randomBytes, scryptSync } from 'node:crypto';

const password = process.argv.slice(2).join(' ');
if (!password) {
	console.error('Usage: bun scripts/hash-password.ts <password>');
	process.exit(1);
}

const salt = randomBytes(16).toString('hex');
const hash = scryptSync(password, salt, 64).toString('hex');
console.log(`scrypt$${salt}$${hash}`);
