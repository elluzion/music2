import contentYaml from '../data/content.yaml?raw';
import type { Release, SiteContent } from '#types/content.js';
import type { Song } from '#types/song.js';
import { readContent } from '#lib/server/content-repository.js';
import { improveSoundcloudArtwork } from './misc.js';

export type ArtworkSize = 't200x200' | 't500x500';

/**
 * The parsed contents of the content repository (YAML file on disk, with the
 * bundled YAML as seed fallback). Validated on read; edits made in the admin
 * panel appear on the next request.
 */
export function getSiteContent(): SiteContent {
	return readContent({ fallbackYaml: contentYaml });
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
	return getSiteContent()
		.releases.filter(isVisible)
		.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate))
		.map((release) => toSong(release, artworkSize));
}

/**
 * Returns a single release by its permalink.
 */
export function getSong(permalink: string, artworkSize: ArtworkSize = 't500x500'): Song | undefined {
	const release = getSiteContent().releases.find((entry) => entry.permalink === permalink && isVisible(entry));
	return release ? toSong(release, artworkSize) : undefined;
}
