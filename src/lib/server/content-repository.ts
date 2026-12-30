/**
 * Server-side content repository (issue #29).
 *
 * Reads/writes the YAML content file on disk, behind a small interface the
 * admin panel uses for all mutations. Kept separate from the public read API
 * (`content.server.ts`) so the YAML implementation can later be swapped for
 * the database introduced in #28 without touching the admin routes.
 */

import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
// `yaml` is CommonJS, so the synthetic default import is the reliable form at runtime.
import YAML from 'yaml';
import type { Release, SiteContent } from '#types/content.js';
import { audioExists, staticDir } from './audio-upload.js';
import { validateSiteContent } from './content-validation.js';

const CONTENT_HEADER = `# Site content. This file is the single source of truth for releases,
# streaming/download links and social profiles.
`;

type CacheEntry = { mtimeMs: number; size: number; content: SiteContent };
const cache = new Map<string, CacheEntry>();

export class ContentValidationError extends Error {
	constructor(public readonly errors: string[]) {
		super(`Invalid content: ${errors.join('; ')}`);
		this.name = 'ContentValidationError';
	}
}

export function contentFilePath(env: NodeJS.ProcessEnv = process.env): string {
	return resolve(env.CONTENT_FILE ?? join(process.cwd(), 'src/lib/data/content.yaml'));
}

/** Maps a stored public `/tracks/...` URL to its file under `static/`. */
export function publicAssetExists(publicPath: string, env: NodeJS.ProcessEnv = process.env): boolean {
	if (!publicPath.startsWith('/')) return false;
	return existsSync(join(staticDir(env), publicPath.replace(/^\//, '')));
}

function parseAndValidate(yaml: string, env: NodeJS.ProcessEnv): SiteContent {
	let parsed: SiteContent;
	try {
		parsed = YAML.parse(yaml) as SiteContent;
	} catch (error) {
		throw new ContentValidationError([`YAML parse error: ${error instanceof Error ? error.message : 'unknown error'}`]);
	}

	const errors = validateSiteContent(parsed, {
		audioExists: (audioUrl) => publicAssetExists(audioUrl, env)
	});
	if (errors.length > 0) throw new ContentValidationError(errors);
	return parsed;
}

/**
 * Reads the content file, falling back to the bundled seed YAML when the file
 * is not present (for example in a serverless bundle without the repo). Cached
 * by mtime/size so edits show up immediately on the next request.
 */
export function readContent(options: { env?: NodeJS.ProcessEnv; fallbackYaml?: string } = {}): SiteContent {
	const env = options.env ?? process.env;
	const path = contentFilePath(env);

	if (existsSync(path)) {
		const stat = statSync(path);
		const cached = cache.get(path);
		if (cached && cached.mtimeMs === stat.mtimeMs && cached.size === stat.size) return cached.content;

		const content = parseAndValidate(readFileSync(path, 'utf8'), env);
		cache.set(path, { mtimeMs: stat.mtimeMs, size: stat.size, content });
		return content;
	}

	if (options.fallbackYaml !== undefined) {
		const content = parseAndValidate(options.fallbackYaml, env);
		cache.set(path, { mtimeMs: -1, size: -1, content });
		return content;
	}

	throw new Error(`Content file not found: ${path}`);
}

/** Validates and atomically writes the content file (temp file + rename). */
export function writeContent(content: SiteContent, env: NodeJS.ProcessEnv = process.env): void {
	const errors = validateSiteContent(content, {
		audioExists: (audioUrl) => publicAssetExists(audioUrl, env)
	});
	if (errors.length > 0) throw new ContentValidationError(errors);

	const yaml = `${CONTENT_HEADER}${YAML.stringify(content)}`;
	// Refuse to write anything that would not parse back to valid content.
	parseAndValidate(yaml, env);

	const path = contentFilePath(env);
	mkdirSync(dirname(path), { recursive: true });
	const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
	try {
		writeFileSync(temp, yaml, 'utf8');
		renameSync(temp, path);
	} catch (error) {
		rmSync(temp, { force: true });
		throw error;
	}
	cache.delete(path);
}

export function getReleaseById(id: number, env: NodeJS.ProcessEnv = process.env): Release | undefined {
	return readContent({ env }).releases.find((release) => release.id === id);
}

/** Creates or replaces a release (matched by id), preserving the others. */
export function saveRelease(release: Release, env: NodeJS.ProcessEnv = process.env): void {
	const content = readContent({ env });
	const exists = content.releases.some((entry) => entry.id === release.id);
	const releases = exists
		? content.releases.map((entry) => (entry.id === release.id ? release : entry))
		: [...content.releases, release];
	writeContent({ ...content, releases }, env);
}

export function deleteRelease(id: number, env: NodeJS.ProcessEnv = process.env): void {
	const content = readContent({ env });
	writeContent({ ...content, releases: content.releases.filter((release) => release.id !== id) }, env);
}

export function saveSiteSettings(
	settings: Pick<SiteContent, 'playlistUrl' | 'socials'>,
	env: NodeJS.ProcessEnv = process.env
): void {
	const content = readContent({ env });
	writeContent({ ...content, ...settings }, env);
}

export { audioExists };
