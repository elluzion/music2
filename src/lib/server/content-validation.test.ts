import { describe, expect, test } from 'bun:test';
import type { Release, SiteContent } from '#types/content.js';
import {
	isValidPermalink,
	isValidReleaseDate,
	nextReleaseId,
	slugifyTitle,
	validateReleaseInput,
	validateSettingsInput,
	validateSiteContent
} from './content-validation.js';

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

const baseInput = {
	title: 'Test Track',
	genre: 'Trap',
	releaseDate: '2026-01-09',
	tempo: '140',
	artUrl: 'https://example.com/art.jpg',
	artists: ['Elluzion'],
	streamLinks: 'https://soundcloud.com/elluzionmusic/test-track',
	downloads: []
};

describe('slugifyTitle / helpers', () => {
	test('slugifies titles into permalinks', () => {
		expect(slugifyTitle('CRITIC (Elluzion Remix)')).toBe('critic-elluzion-remix');
		expect(slugifyTitle('Café — Déjà Vu!')).toBe('cafe-deja-vu');
		expect(slugifyTitle('')).toBe('');
	});

	test('permalink and date rules', () => {
		expect(isValidPermalink('u-dont-want-me')).toBe(true);
		expect(isValidPermalink('Bad-Permalink')).toBe(false);
		expect(isValidPermalink('double--hyphen')).toBe(false);
		expect(isValidReleaseDate('2026-12-29')).toBe(true);
		expect(isValidReleaseDate('2026-02-30')).toBe(false);
		expect(isValidReleaseDate('29.12.2026')).toBe(false);
	});

	test('nextReleaseId picks the next free integer', () => {
		expect(nextReleaseId([release({ id: 67 }), release({ id: 60, permalink: 'other' })])).toBe(68);
		expect(nextReleaseId([])).toBe(1);
	});
});

describe('validateReleaseInput', () => {
	test('creates a release with auto id and derived permalink', () => {
		const result = validateReleaseInput(baseInput, {
			releases: [release({ id: 5, permalink: 'other' })],
			audioExists: () => true
		});
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(result.release.id).toBe(6);
		expect(result.release.permalink).toBe('test-track');
		expect(result.release.audioUrl).toBe('/tracks/test-track.mp3');
		expect(result.release.tempo).toBe(140);
		expect(result.release.label).toBeNull();
		expect(result.release.hiddenBeforeRelease).toBe(false);
	});

	test('requires title, genre, valid date and https art', () => {
		const result = validateReleaseInput(
			{ ...baseInput, title: ' ', genre: '', releaseDate: '2026-13-01', artUrl: 'http://example.com/art.jpg' },
			{ releases: [], audioExists: () => true }
		);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.title).toBeDefined();
		expect(result.errors.genre).toBeDefined();
		expect(result.errors.releaseDate).toBeDefined();
		expect(result.errors.artUrl).toBeDefined();
	});

	test('rejects duplicate permalinks case-insensitively', () => {
		const result = validateReleaseInput(
			{ ...baseInput, permalink: 'Test-Track' },
			{ releases: [release({ permalink: 'test-track' })], audioExists: () => true }
		);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.errors.permalink).toBeDefined();
	});

	test('enforces tempo, artists, links and downloads', () => {
		const result = validateReleaseInput(
			{
				...baseInput,
				tempo: 'fast',
				artists: [' ', ''],
				streamLinks: 'http://insecure.example/x\nhttps://unknown.example/y',
				downloads: [{ url: 'http://bad', edit: '', format: 'flac' }]
			},
			{ releases: [], audioExists: () => true }
		);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.tempo).toBeDefined();
		expect(result.errors.artists).toBeDefined();
		expect(result.errors['streamLinks.0']).toBeDefined();
		expect(result.errors['downloads.0.url']).toBeDefined();
		expect(result.errors['downloads.0.edit']).toBeDefined();
		expect(result.errors['downloads.0.format']).toBeDefined();
		expect(result.warnings).toContain('Unrecognized streaming host: unknown.example');
	});

	test('requires an existing preview file', () => {
		const result = validateReleaseInput(baseInput, { releases: [], audioExists: () => false });
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.errors.audioUrl).toContain('preview MP3');
	});

	test('edit keeps id and permalink immutable', () => {
		const existing = release();
		const result = validateReleaseInput(
			{ ...baseInput, permalink: 'changed', title: 'Renamed' },
			{ releases: [existing], currentId: existing.id, audioExists: () => true }
		);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.permalink).toContain('cannot be changed');

		const ok = validateReleaseInput(
			{ ...baseInput, title: 'Renamed' },
			{ releases: [existing], currentId: existing.id, audioExists: () => true }
		);
		expect(ok.ok).toBe(true);
		if (ok.ok) {
			expect(ok.release.id).toBe(1);
			expect(ok.release.permalink).toBe('test-track');
			expect(ok.release.title).toBe('Renamed');
		}

		const decimal = validateReleaseInput({ ...baseInput, tempo: '131.75' }, { releases: [], audioExists: () => true });
		expect(decimal.ok).toBe(true);
		if (decimal.ok) expect(decimal.release.tempo).toBe(131.75);
	});
});

describe('validateSettingsInput', () => {
	test('accepts valid playlist and socials', () => {
		const result = validateSettingsInput({
			playlistUrl: 'https://open.spotify.com/playlist/x',
			socials: [{ platform: 'spotify', href: 'https://open.spotify.com/artist/x' }]
		});
		expect(result.ok).toBe(true);
	});

	test('rejects invalid urls and platforms', () => {
		const result = validateSettingsInput({
			playlistUrl: 'http://example.com',
			socials: [{ platform: 'myspace', href: 'not-a-url' }]
		});
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.errors.playlistUrl).toBeDefined();
		expect(result.errors['socials.0.platform']).toBeDefined();
		expect(result.errors['socials.0.href']).toBeDefined();
	});
});

describe('validateSiteContent', () => {
	test('detects duplicate ids/permalinks, bad dates and missing audio', () => {
		const content: SiteContent = {
			playlistUrl: 'https://open.spotify.com/playlist/x',
			socials: [],
			releases: [
				release(),
				release({ id: 1, permalink: 'TEST-TRACK', releaseDate: 'bad', audioUrl: '/tracks/test-track.mp3' })
			]
		};
		const errors = validateSiteContent(content, { audioExists: (path) => path !== '/tracks/test-track.mp3' });
		const joined = errors.join('\n');
		expect(joined).toContain('Duplicate release id');
		expect(joined).toContain('Duplicate permalink');
		expect(joined).toContain('Release date');
		expect(joined).toContain('preview MP3');
	});
});
