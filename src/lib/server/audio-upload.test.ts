import { describe, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	AudioUploadError,
	MAX_AUDIO_BYTES,
	audioExists,
	audioFilePath,
	hasMp3MagicBytes,
	removeAudioFile,
	saveAudioUpload,
	validateAudioUpload
} from './audio-upload.js';

const ID3 = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);
const FRAME = new Uint8Array([0xff, 0xfb, 0x90, 0x00]);
const NOT_MP3 = new Uint8Array([0x00, 0x01, 0x02, 0x03]);

describe('MP3 validation', () => {
	test('magic bytes', () => {
		expect(hasMp3MagicBytes(ID3)).toBe(true);
		expect(hasMp3MagicBytes(FRAME)).toBe(true);
		expect(hasMp3MagicBytes(NOT_MP3)).toBe(false);
		expect(hasMp3MagicBytes(new Uint8Array([0xff, 0x00, 0x00, 0x00]))).toBe(false);
	});

	test('rejects wrong extension, type, size and content', () => {
		const ok = { name: 'preview.mp3', type: 'audio/mpeg', size: 4, bytes: FRAME };
		expect(() => validateAudioUpload(ok)).not.toThrow();
		expect(() => validateAudioUpload({ ...ok, name: 'preview.wav' })).toThrow(AudioUploadError);
		expect(() => validateAudioUpload({ ...ok, type: 'text/plain' })).toThrow(AudioUploadError);
		expect(() => validateAudioUpload({ ...ok, size: 0 })).toThrow(AudioUploadError);
		expect(() => validateAudioUpload({ ...ok, size: MAX_AUDIO_BYTES + 1 })).toThrow(AudioUploadError);
		expect(() => validateAudioUpload({ ...ok, bytes: NOT_MP3 })).toThrow(AudioUploadError);
		expect(() => validateAudioUpload({ ...ok, type: '' })).not.toThrow();
	});
});

describe('audio storage', () => {
	test('derives the path from the permalink and rejects traversal', () => {
		const env = { STATIC_DIR: '/tmp/music2-static-test' };
		expect(audioFilePath('live-it-up', env)).toBe('/tmp/music2-static-test/tracks/live-it-up.mp3');
		expect(() => audioFilePath('../evil', env)).toThrow(AudioUploadError);
		expect(() => audioFilePath('Bad', env)).toThrow(AudioUploadError);
	});

	test('saves atomically, replaces existing audio and removes it on request', async () => {
		const root = mkdtempSync(join(tmpdir(), 'music2-audio-'));
		const env = { STATIC_DIR: join(root, 'static') };
		try {
			const file = new File([FRAME], 'preview.mp3', { type: 'audio/mpeg' });
			const url = await saveAudioUpload('test-track', file, env);
			expect(url).toBe('/tracks/test-track.mp3');
			expect(audioExists('test-track', env)).toBe(true);
			expect(readFileSync(audioFilePath('test-track', env))[0]).toBe(0xff);

			const replacement = new File([ID3], 'preview.mp3', { type: 'audio/mpeg' });
			await saveAudioUpload('test-track', replacement, env);
			expect(readFileSync(audioFilePath('test-track', env))[0]).toBe(0x49);

			removeAudioFile('test-track', env);
			expect(existsSync(audioFilePath('test-track', env))).toBe(false);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('invalid upload does not create or overwrite the preview', async () => {
		const root = mkdtempSync(join(tmpdir(), 'music2-audio-'));
		const env = { STATIC_DIR: join(root, 'static') };
		try {
			const good = new File([FRAME], 'preview.mp3', { type: 'audio/mpeg' });
			await saveAudioUpload('test-track', good, env);
			const bad = new File([NOT_MP3], 'preview.mp3', { type: 'audio/mpeg' });
			await expect(saveAudioUpload('test-track', bad, env)).rejects.toBeInstanceOf(AudioUploadError);
			// The original file is untouched.
			expect(readFileSync(audioFilePath('test-track', env))[0]).toBe(0xff);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
