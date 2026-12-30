/**
 * Preview MP3 upload handling for the admin panel (issue #29).
 *
 * The public path is always derived from the validated permalink
 * (`/tracks/<permalink>.mp3`), never from user input. Files are validated by
 * extension, content type and MP3 magic bytes, size-capped, and written
 * atomically (temp file + rename) so a failed upload never truncates an
 * existing preview.
 */

import { existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

export const MAX_AUDIO_BYTES = 20 * 1024 * 1024;

export class AudioUploadError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'AudioUploadError';
	}
}

export function staticDir(env: NodeJS.ProcessEnv = process.env): string {
	return resolve(env.STATIC_DIR ?? join(process.cwd(), 'static'));
}

/** Maps a public `/tracks/<permalink>.mp3` path to its file on disk. */
export function audioFilePath(permalink: string, env: NodeJS.ProcessEnv = process.env): string {
	if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(permalink)) {
		throw new AudioUploadError('Invalid permalink for audio path.');
	}
	return join(staticDir(env), 'tracks', `${permalink}.mp3`);
}

export function audioExists(permalink: string, env: NodeJS.ProcessEnv = process.env): boolean {
	try {
		return existsSync(audioFilePath(permalink, env));
	} catch {
		return false;
	}
}

/** Accepts ID3 tags or a raw MPEG audio frame sync (0xFF 0xEx). */
export function hasMp3MagicBytes(bytes: Uint8Array): boolean {
	if (bytes.length < 4) return false;
	if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) return true;
	return bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
}

export function validateAudioUpload(file: { name: string; type: string; size: number; bytes: Uint8Array }): void {
	if (!/\.mp3$/i.test(file.name)) {
		throw new AudioUploadError('Preview must be an .mp3 file.');
	}
	if (file.type && !['audio/mpeg', 'audio/mp3'].includes(file.type.toLowerCase())) {
		throw new AudioUploadError('Preview must be an MP3 audio file.');
	}
	if (file.size <= 0) throw new AudioUploadError('Preview file is empty.');
	if (file.size > MAX_AUDIO_BYTES) {
		throw new AudioUploadError(`Preview must be smaller than ${Math.round(MAX_AUDIO_BYTES / (1024 * 1024))} MB.`);
	}
	if (!hasMp3MagicBytes(file.bytes)) {
		throw new AudioUploadError('Preview file is not a valid MP3.');
	}
}

/** Validates and atomically writes the uploaded preview; returns the public URL. */
export async function saveAudioUpload(
	permalink: string,
	file: File,
	env: NodeJS.ProcessEnv = process.env
): Promise<string> {
	const bytes = new Uint8Array(await file.arrayBuffer());
	validateAudioUpload({ name: file.name, type: file.type, size: file.size, bytes });

	const target = audioFilePath(permalink, env);
	mkdirSync(dirname(target), { recursive: true });
	const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
	try {
		writeFileSync(temp, bytes);
		renameSync(temp, target);
	} catch (error) {
		rmSync(temp, { force: true });
		throw error;
	}
	return `/tracks/${permalink}.mp3`;
}

export function removeAudioFile(permalink: string, env: NodeJS.ProcessEnv = process.env): void {
	rmSync(audioFilePath(permalink, env), { force: true });
}
