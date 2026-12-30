import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Release, SiteContent } from '#types/content.js';
import {
	ContentValidationError,
	deleteRelease,
	readContent,
	saveRelease,
	saveSiteSettings,
	writeContent
} from './content-repository.js';

function tempEnv() {
	const root = mkdtempSync(join(tmpdir(), 'music2-content-'));
	const staticDir = join(root, 'static');
	mkdirSync(join(staticDir, 'tracks'), { recursive: true });
	writeFileSync(join(staticDir, 'tracks', 'test-track.mp3'), new Uint8Array([0x49, 0x44, 0x33, 0x04]));
	return {
		env: { CONTENT_FILE: join(root, 'content.yaml'), STATIC_DIR: staticDir },
		root
	};
}

function release(overrides: Partial<Release> = {}): Release {
	return {
		id: 1,
		title: 'Test Track',
		permalink: 'test-track',
		genre: 'Trap',
		releaseDate: '2026-01-09',
		label: null,
		tempo: 140,
		key: null,
		artUrl: 'https://example.com/art.jpg',
		type: 'Original',
		artists: ['Elluzion'],
		audioUrl: '/tracks/test-track.mp3',
		hiddenBeforeRelease: false,
		streamLinks: ['https://soundcloud.com/elluzionmusic/test-track'],
		downloads: [],
		...overrides
	};
}

function content(): SiteContent {
	return {
		playlistUrl: 'https://open.spotify.com/playlist/x',
		socials: [{ platform: 'spotify', href: 'https://open.spotify.com/artist/x' }],
		releases: [release()]
	};
}

describe('content repository', () => {
	test('reads the bundled fallback when no file exists', () => {
		const { env, root } = tempEnv();
		try {
			const fallbackYaml = `playlistUrl: https://open.spotify.com/playlist/x
socials: []
releases:
  - id: 1
    title: Test Track
    permalink: test-track
    genre: Trap
    releaseDate: 2026-01-09
    label: null
    tempo: 140
    key: null
    artUrl: https://example.com/art.jpg
    type: Original
    artists:
      - Elluzion
    audioUrl: /tracks/test-track.mp3
    hiddenBeforeRelease: false
    streamLinks: []
    downloads: []
`;
			const parsed = readContent({ env, fallbackYaml });
			expect(parsed.releases).toHaveLength(1);
			expect(parsed.releases[0].permalink).toBe('test-track');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('writes and reads content atomically, and reflects edits', () => {
		const { env, root } = tempEnv();
		try {
			writeContent(content(), env);
			const yaml = readFileSync(env.CONTENT_FILE, 'utf8');
			expect(yaml.startsWith('# Site content.')).toBe(true);

			expect(readContent({ env }).releases[0].title).toBe('Test Track');

			saveRelease(release({ title: 'Renamed', streamLinks: ['https://youtu.be/x'] }), env);
			expect(readContent({ env }).releases[0].title).toBe('Renamed');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('saveRelease appends new releases and deleteRelease removes them', () => {
		const { env, root } = tempEnv();
		try {
			writeContent(content(), env);
			// Audio for the new release does not exist -> refused.
			expect(() => saveRelease(release({ id: 2, permalink: 'other', audioUrl: '/tracks/other.mp3' }), env)).toThrow(
				ContentValidationError
			);
			expect(readContent({ env }).releases).toHaveLength(1);

			writeFileSync(`${env.STATIC_DIR}/tracks/other.mp3`, new Uint8Array([0x49, 0x44, 0x33]));
			saveRelease(release({ id: 2, permalink: 'other', audioUrl: '/tracks/other.mp3' }), env);
			expect(readContent({ env }).releases).toHaveLength(2);

			deleteRelease(2, env);
			expect(readContent({ env }).releases.map((entry) => entry.id)).toEqual([1]);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('saveSiteSettings updates playlist and socials', () => {
		const { env, root } = tempEnv();
		try {
			writeContent(content(), env);
			saveSiteSettings(
				{
					playlistUrl: 'https://music.apple.com/playlist/y',
					socials: [{ platform: 'youtube', href: 'https://youtube.com/@elluzion' }]
				},
				env
			);
			const saved = readContent({ env });
			expect(saved.playlistUrl).toBe('https://music.apple.com/playlist/y');
			expect(saved.socials[0].platform).toBe('youtube');
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});

	test('refuses to write invalid content and leaves the file untouched', () => {
		const { env, root } = tempEnv();
		try {
			writeContent(content(), env);
			const before = readFileSync(env.CONTENT_FILE, 'utf8');
			const invalid = content();
			invalid.releases[0].releaseDate = 'not-a-date';
			expect(() => writeContent(invalid, env)).toThrow(ContentValidationError);
			// The invalid write must not replace the file (writeContent validates first).
			expect(readFileSync(env.CONTENT_FILE, 'utf8')).toBe(before);
		} finally {
			rmSync(root, { recursive: true, force: true });
		}
	});
});
