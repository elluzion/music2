import { existsSync } from 'node:fs';
import { join } from 'node:path';
import contentYaml from '../data/content.yaml?raw';
import type { Release, SiteContent } from '#types/content.js';
import type { Song } from '#types/song.js';
// `yaml` is CommonJS, so the synthetic default import is the reliable form at runtime.
import YAML from 'yaml';
import { improveSoundcloudArtwork } from './misc.js';

export type ArtworkSize = 't200x200' | 't500x500';

/**
 * The parsed contents of `src/lib/data/content.yaml`.
 */
export const siteContent = YAML.parse(contentYaml) as SiteContent;

const ids = new Set<number>();
const permalinks = new Set<string>();

for (const release of siteContent.releases) {
	if (permalinks.has(release.permalink)) {
		throw new Error(`Duplicate permalink "${release.permalink}" in content.yaml`);
	}
	permalinks.add(release.permalink);
	if (ids.has(release.id)) {
		throw new Error(`Duplicate release id ${release.id} in content.yaml`);
	}
	ids.add(release.id);
	if (Number.isNaN(Date.parse(release.releaseDate))) {
		throw new Error(`Invalid releaseDate "${release.releaseDate}" for "${release.permalink}" in content.yaml`);
	}
	if (release.audioUrl && !existsSync(join(process.cwd(), 'static', release.audioUrl.replace(/^\//, '')))) {
		throw new Error(`Audio file "${release.audioUrl}" for "${release.permalink}" is missing in static/`);
	}
}

function isVisible(release: Release): boolean {
	return !release.hiddenBeforeRelease || new Date(release.releaseDate) <= new Date();
}

function toSong(release: Release, artworkSize: ArtworkSize): Song {
	return {
		id: release.id,
		permalink: release.permalink,
		title: release.title,
		genre: release.genre,
		releaseDate: new Date(release.releaseDate),
		label: release.label ?? undefined,
		tempo: release.tempo ?? undefined,
		artUrl: improveSoundcloudArtwork(release.artUrl, artworkSize),
		type: release.type ?? '',
		key: release.key ?? undefined,
		artists: release.artists,
		fileUrl: release.audioUrl ?? undefined,
		streamLinks: release.streamLinks,
		downloadLinks: release.downloads
	};
}

/**
 * Returns every release, newest first.
 */
export function getAllSongs(artworkSize: ArtworkSize = 't500x500'): Song[] {
	return siteContent.releases
		.filter(isVisible)
		.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
		.map((release) => toSong(release, artworkSize));
}

/**
 * Returns a single release by its permalink.
 */
export function getSong(permalink: string, artworkSize: ArtworkSize = 't500x500'): Song | undefined {
	const release = siteContent.releases.find((entry) => entry.permalink === permalink && isVisible(entry));
	return release ? toSong(release, artworkSize) : undefined;
}
