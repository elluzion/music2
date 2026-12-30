/**
 * Shared validation for release/site content (issue #29).
 *
 * Used on every admin write (so invalid content never reaches the content
 * file) and on every repository read/seed (replacing the old module-load
 * invariants in `content.server.ts`). Pure functions — no fs or env access —
 * so they can be unit-tested and reused by both the admin panel and the
 * public site's content loader.
 */

import type { Release, SiteContent, SocialLink, SocialPlatform } from '#types/content.js';
import type { DownloadLink } from '#types/song.js';

export const SOCIAL_PLATFORMS: SocialPlatform[] = ['spotify', 'apple-music', 'soundcloud', 'youtube', 'instagram'];
export const DOWNLOAD_FORMATS = ['mp3', 'wav'] as const;

/** Mirrors `linkIncludes` from `src/lib/data/platforms.ts` (kept free of Svelte icons). */
const RECOGNIZED_LINK_HOSTS = [
	'amazon',
	'apple',
	'deezer',
	'pandora',
	'soundcloud',
	'spotify',
	'tidal',
	'youtu',
	'discord',
	'instagram'
];

const PERMALINK_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export type FieldErrors = Record<string, string>;

export type ReleaseInput = {
	title?: unknown;
	permalink?: unknown;
	genre?: unknown;
	releaseDate?: unknown;
	label?: unknown;
	tempo?: unknown;
	key?: unknown;
	artUrl?: unknown;
	type?: unknown;
	artists?: unknown;
	hiddenBeforeRelease?: unknown;
	streamLinks?: unknown;
	downloads?: unknown;
};

export type ReleaseValidationContext = {
	/** All releases currently stored (used for id assignment and uniqueness). */
	releases: Release[];
	/** Set when editing an existing release; omit when creating one. */
	currentId?: number;
	/** Returns whether the preview file for a public `/tracks/...` path exists. */
	audioExists?: (audioUrl: string) => boolean;
};

export type ReleaseValidationResult =
	| { ok: true; release: Release; warnings: string[] }
	| { ok: false; errors: FieldErrors; warnings: string[] };

export type SettingsInput = {
	playlistUrl?: unknown;
	socials?: unknown;
};

export type SettingsValidationResult =
	| { ok: true; settings: Pick<SiteContent, 'playlistUrl' | 'socials'>; warnings: string[] }
	| { ok: false; errors: FieldErrors; warnings: string[] };

export function asTrimmedString(value: unknown): string {
	if (typeof value === 'string') return value.trim();
	if (typeof value === 'number' && Number.isFinite(value)) return String(value);
	return '';
}

export function isHttpsUrl(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	const trimmed = value.trim();
	if (!trimmed) return false;
	try {
		return new URL(trimmed).protocol === 'https:';
	} catch {
		return false;
	}
}

/** Lowercases, strips diacritics, and hyphenates a title into a permalink. */
export function slugifyTitle(title: string): string {
	return title
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80)
		.replace(/-+$/g, '');
}

export function isValidPermalink(value: string): boolean {
	return PERMALINK_PATTERN.test(value);
}

export function isValidReleaseDate(value: string): boolean {
	if (!DATE_PATTERN.test(value)) return false;
	const date = new Date(`${value}T00:00:00Z`);
	return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function nextReleaseId(releases: Release[]): number {
	return releases.reduce((max, release) => Math.max(max, release.id), 0) + 1;
}

export function previewAudioPath(permalink: string): string {
	return `/tracks/${permalink}.mp3`;
}

function toStringList(value: unknown): string[] {
	if (Array.isArray(value)) return value.flatMap((entry) => (typeof entry === 'string' ? [entry] : []));
	if (typeof value === 'string') return value.split(/\r?\n/);
	return [];
}

function parseOptionalText(value: unknown): string | null {
	const text = asTrimmedString(value);
	return text ? text : null;
}

function parseBoolean(value: unknown): boolean {
	return value === true || value === 'true' || value === 'on' || value === '1';
}

function releaseErrors(
	release: Release,
	options: { existing: Release[]; audioExists?: (audioUrl: string) => boolean }
): FieldErrors {
	const errors: FieldErrors = {};

	if (!release.title) errors.title = 'Title is required.';
	if (!release.genre) errors.genre = 'Genre is required.';
	if (!isValidReleaseDate(release.releaseDate)) {
		errors.releaseDate = 'Release date must be a valid YYYY-MM-DD date.';
	}

	if (options.existing.some((other) => other.id === release.id)) {
		errors.id = `Release id ${release.id} is already in use.`;
	}

	if (!isValidPermalink(release.permalink)) {
		errors.permalink = 'Permalink must be lowercase letters, digits and single hyphens.';
	} else if (options.existing.some((other) => other.permalink.toLowerCase() === release.permalink.toLowerCase())) {
		errors.permalink = `Permalink "${release.permalink}" is already used by another release.`;
	}

	if (!isHttpsUrl(release.artUrl)) errors.artUrl = 'Artwork URL must be a valid https:// URL.';
	if (release.artists.length === 0 || release.artists.some((artist) => !artist.trim())) {
		errors.artists = 'At least one non-empty artist is required.';
	}
	if (release.tempo !== null && (!Number.isFinite(release.tempo) || release.tempo <= 0)) {
		errors.tempo = 'Tempo must be a positive number of BPM.';
	}

	const expectedAudio = previewAudioPath(release.permalink);
	if (!release.audioUrl || release.audioUrl !== expectedAudio) {
		errors.audioUrl = `Preview audio must be ${expectedAudio}.`;
	} else if (options.audioExists && !options.audioExists(release.audioUrl)) {
		errors.audioUrl = 'A preview MP3 is required — upload one before saving.';
	}

	release.streamLinks.forEach((link, index) => {
		if (!isHttpsUrl(link)) {
			errors[`streamLinks.${index}`] = 'Streaming link must be a valid https:// URL.';
		}
	});

	release.downloads.forEach((download, index) => {
		if (!isHttpsUrl(download.url)) {
			errors[`downloads.${index}.url`] = 'Download URL must be a valid https:// URL.';
		}
		if (!download.edit.trim()) {
			errors[`downloads.${index}.edit`] = 'Download edit name is required.';
		}
		if (!(DOWNLOAD_FORMATS as readonly string[]).includes(download.format)) {
			errors[`downloads.${index}.format`] = 'Download format must be mp3 or wav.';
		}
	});

	return errors;
}

function streamLinkWarnings(links: string[]): string[] {
	const warnings: string[] = [];
	for (const link of links) {
		let host = '';
		try {
			host = new URL(link).hostname;
		} catch {
			continue;
		}
		const recognized = RECOGNIZED_LINK_HOSTS.some((needle) => link.includes(needle));
		if (!recognized) warnings.push(`Unrecognized streaming host: ${host}`);
	}
	return warnings;
}

function parseDownloads(value: unknown): DownloadLink[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((entry) => {
		if (entry === null || typeof entry !== 'object') return [];
		const record = entry as Record<string, unknown>;
		const format = asTrimmedString(record.format) || 'mp3';
		return [
			{
				url: asTrimmedString(record.url),
				edit: asTrimmedString(record.edit),
				format: format === 'wav' ? 'wav' : format === 'mp3' ? 'mp3' : (format as DownloadLink['format'])
			}
		];
	});
}

/**
 * Validates a release from raw admin input. `id`, `permalink` (when editing)
 * and `audioUrl` are server-controlled, never taken from untrusted input.
 */
export function validateReleaseInput(input: ReleaseInput, context: ReleaseValidationContext): ReleaseValidationResult {
	const errors: FieldErrors = {};
	const warnings: string[] = [];

	let existing: Release | undefined;
	if (context.currentId !== undefined) {
		existing = context.releases.find((release) => release.id === context.currentId);
		if (!existing) {
			return { ok: false, errors: { _form: 'Release not found.' }, warnings };
		}
	}
	const otherReleases = context.releases.filter((release) => release.id !== context.currentId);

	const id = existing ? existing.id : nextReleaseId(context.releases);
	const title = asTrimmedString(input.title);

	let permalink: string;
	if (existing) {
		const requested = asTrimmedString(input.permalink);
		if (requested && requested !== existing.permalink) {
			errors.permalink = 'Permalink cannot be changed after creation.';
		}
		permalink = existing.permalink;
	} else {
		permalink = asTrimmedString(input.permalink).toLowerCase() || slugifyTitle(title);
		if (!permalink) errors.permalink = 'Permalink is required.';
	}

	const genre = asTrimmedString(input.genre);
	const releaseDate = asTrimmedString(input.releaseDate);
	const label = parseOptionalText(input.label);
	const key = parseOptionalText(input.key);
	const artUrl = asTrimmedString(input.artUrl);
	const type = parseOptionalText(input.type);

	const tempoRaw = asTrimmedString(input.tempo);
	let tempo: number | null = null;
	if (tempoRaw !== '') {
		if (!/^\d+(?:\.\d+)?$/.test(tempoRaw) || !Number.isFinite(Number(tempoRaw)) || Number(tempoRaw) <= 0) {
			errors.tempo = 'Tempo must be a positive number of BPM.';
		} else {
			tempo = Number(tempoRaw);
		}
	}

	const artists = toStringList(input.artists)
		.map((artist) => artist.trim())
		.filter(Boolean);

	const streamLinks = toStringList(input.streamLinks)
		.map((link) => link.trim())
		.filter(Boolean)
		.filter((link, index, all) => all.indexOf(link) === index);

	const downloads = parseDownloads(input.downloads);
	const audioUrl = permalink ? previewAudioPath(permalink) : '';

	const release: Release = {
		id,
		title,
		permalink: permalink || 'invalid',
		genre,
		releaseDate,
		label,
		tempo,
		key,
		artUrl,
		type,
		artists,
		audioUrl: audioUrl || null,
		hiddenBeforeRelease: parseBoolean(input.hiddenBeforeRelease),
		streamLinks,
		downloads
	};

	const fieldErrors = releaseErrors(release, { existing: otherReleases, audioExists: context.audioExists });
	for (const [field, message] of Object.entries(fieldErrors)) {
		// Keep a more specific tempo message from input parsing.
		if (!errors[field]) errors[field] = message;
	}
	warnings.push(...streamLinkWarnings(streamLinks));

	if (Object.keys(errors).length > 0) return { ok: false, errors, warnings };
	return { ok: true, release, warnings };
}

export function validateSettingsInput(input: SettingsInput): SettingsValidationResult {
	const errors: FieldErrors = {};
	const playlistUrl = asTrimmedString(input.playlistUrl);
	if (!isHttpsUrl(playlistUrl)) errors.playlistUrl = 'Playlist URL must be a valid https:// URL.';

	const socials: SocialLink[] = [];
	if (!Array.isArray(input.socials)) {
		errors.socials = 'Socials must be a list.';
	} else {
		input.socials.forEach((entry, index) => {
			if (entry === null || typeof entry !== 'object') {
				errors[`socials.${index}.platform`] = 'Invalid social entry.';
				return;
			}
			const record = entry as Record<string, unknown>;
			const platform = asTrimmedString(record.platform);
			const href = asTrimmedString(record.href);
			if (!(SOCIAL_PLATFORMS as string[]).includes(platform)) {
				errors[`socials.${index}.platform`] = `Platform must be one of ${SOCIAL_PLATFORMS.join(', ')}.`;
			}
			if (!isHttpsUrl(href)) {
				errors[`socials.${index}.href`] = 'Profile URL must be a valid https:// URL.';
			}
			socials.push({ platform: platform as SocialPlatform, href });
		});
	}

	if (Object.keys(errors).length > 0) return { ok: false, errors, warnings: [] };
	return { ok: true, settings: { playlistUrl, socials }, warnings: [] };
}

/**
 * Checks all stored content invariants (the ones the public site and build
 * previously enforced only when the content module loaded).
 */
export function validateSiteContent(
	content: SiteContent,
	options: { audioExists?: (audioUrl: string) => boolean } = {}
): string[] {
	const errors: string[] = [];

	if (!isHttpsUrl(content.playlistUrl)) {
		errors.push('playlistUrl must be a valid https:// URL.');
	}

	if (!Array.isArray(content.socials)) {
		errors.push('socials must be a list.');
	} else {
		content.socials.forEach((social, index) => {
			if (!(SOCIAL_PLATFORMS as string[]).includes(social?.platform)) {
				errors.push(`socials[${index}].platform is not a supported platform.`);
			}
			if (!isHttpsUrl(social?.href)) {
				errors.push(`socials[${index}].href must be a valid https:// URL.`);
			}
		});
	}

	if (!Array.isArray(content.releases)) {
		errors.push('releases must be a list.');
		return errors;
	}

	const ids = new Set<number>();
	const permalinks = new Set<string>();
	for (const release of content.releases) {
		const label = release.permalink || `id ${release.id}`;
		if (ids.has(release.id)) errors.push(`Duplicate release id ${release.id}.`);
		ids.add(release.id);

		const key = (release.permalink ?? '').toLowerCase();
		if (permalinks.has(key)) errors.push(`Duplicate permalink "${release.permalink}".`);
		permalinks.add(key);

		const fieldErrors = releaseErrors(release, { existing: [], audioExists: options.audioExists });
		for (const message of Object.values(fieldErrors)) {
			errors.push(`Release "${label}": ${message}`);
		}
	}

	return errors;
}
