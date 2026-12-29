/**
 * Automatic streaming-link discovery for releases (issue #29).
 *
 * Server-side only: this module is meant to be called from an authenticated
 * admin action/endpoint, never from the browser — it uses optional API
 * credentials from the environment and fans out to third-party catalogs.
 *
 * Given either an existing streaming link (e.g. SoundCloud or Spotify) or an
 * artist + title, it resolves the song and collects the important platform
 * links (`streamLinks` in the content model) for it:
 *
 * 1. A seed URL is classified and kept as-is; platform oEmbed endpoints
 *    (SoundCloud, Spotify, YouTube) resolve its title/artist for searching.
 * 2. If `SONG_LINK_API_KEY` is configured, the seed is expanded cross-platform
 *    via the Songlink/Odesli API. The public Songlink API now requires a key,
 *    so without one this step is skipped with a warning.
 * 3. Catalog search fills the gaps: iTunes and Deezer need no credentials;
 *    Spotify (`SPOTIFY_CLIENT_ID`/`SPOTIFY_CLIENT_SECRET`) and SoundCloud
 *    (`SOUNDCLOUD_CLIENT_ID`) search run only when configured. Candidates are
 *    scored by normalized title/artist match so unrelated search hits are
 *    dropped instead of linked.
 *
 * Everything merges into one link per platform (seed > Songlink > search),
 * validated as `https://` URLs. Upstream failures degrade to whatever was
 * found plus entries in `warnings`; a text search with no acceptable match
 * throws `LinkNotFoundError` so the admin can correct the input.
 */

export type StreamingPlatformId =
	| 'amazon-music'
	| 'apple-music'
	| 'deezer'
	| 'pandora'
	| 'soundcloud'
	| 'spotify'
	| 'tidal'
	| 'youtube';

export type LinkSource = 'seed' | 'songlink' | 'itunes' | 'deezer' | 'spotify' | 'soundcloud';

export type DiscoveredLink = {
	platform: StreamingPlatformId;
	url: string;
	source: LinkSource;
};

export type LinkDiscoveryInput = { url: string } | { artists: string[]; title: string };

export type LinkDiscoveryResult = {
	/** The link the song was resolved from, when one was identified. */
	seedUrl?: string;
	title?: string;
	artists: string[];
	links: DiscoveredLink[];
	warnings: string[];
};

export class LinkNotFoundError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'LinkNotFoundError';
	}
}

export class InvalidLinkInputError extends Error {
	constructor(message: string) {
		super(message);
		this.name = 'InvalidLinkInputError';
	}
}

/** Minimal structural fetch so tests can inject a fake without a network. */
export type FetchLike = (
	input: string | URL,
	init?: { headers?: Record<string, string>; method?: string; body?: string; signal?: AbortSignal }
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export type LinkFinderDeps = {
	fetch?: FetchLike;
	env?: Record<string, string | undefined>;
};

type Candidate = {
	title: string;
	artist: string;
	url: string;
	platform: StreamingPlatformId;
	source: LinkSource;
	score: number;
};

// Mirrors the streaming subset of `PLATFORMS` in `src/lib/data/platforms.ts`.
// Duplicated here because that module imports Svelte icon components, which
// must not be pulled into the server bundle.
const HOST_PLATFORMS: [hostContains: string, platform: StreamingPlatformId][] = [
	['soundcloud.com', 'soundcloud'],
	['spotify.link', 'spotify'],
	['open.spotify.com', 'spotify'],
	['music.apple.com', 'apple-music'],
	['deezer.com', 'deezer'],
	['tidal.com', 'tidal'],
	['music.amazon.', 'amazon-music'],
	['amazon.', 'amazon-music'],
	['youtu.be', 'youtube'],
	['youtube.com', 'youtube'],
	['pandora.com', 'pandora']
];

const SONG_LINK_PLATFORMS: Record<string, StreamingPlatformId> = {
	spotify: 'spotify',
	appleMusic: 'apple-music',
	youtube: 'youtube',
	soundcloud: 'soundcloud',
	tidal: 'tidal',
	deezer: 'deezer',
	amazonMusic: 'amazon-music',
	pandora: 'pandora'
};

const MIN_MATCH_SCORE = 60;
const REQUEST_TIMEOUT_MS = 8_000;

/** Resolves the streaming platform for a URL by hostname, if recognized. */
export function platformForUrl(url: string): StreamingPlatformId | undefined {
	try {
		const host = new URL(url).hostname;
		return HOST_PLATFORMS.find(([contains]) => host.includes(contains))?.[1];
	} catch {
		return undefined;
	}
}

function isHttpsUrl(value: unknown): value is string {
	if (typeof value !== 'string') return false;
	try {
		return new URL(value).protocol === 'https:';
	} catch {
		return false;
	}
}

/** Lowercases, strips diacritics/punctuation, and collapses whitespace for matching. */
export function normalizeForMatch(text: string): string {
	return text
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/&/g, ' and ')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim()
		.replace(/\s+/g, ' ');
}

/** Match key for a title: bracketed suffixes and "- Single"-style tails removed. */
export function titleCore(title: string): string {
	return normalizeForMatch(
		title
			.replace(/\s*\([^)]*\)/g, ' ')
			.replace(/\s*\[[^\]]*\]/g, ' ')
			.replace(/\s*-\s*(single|ep|remaster(ed)?(\s+\d{4})?|\d{4}\s+remaster(ed)?)\s*$/i, ' ')
	);
}

function tokenOverlap(a: string, b: string): number {
	const setA = new Set(a.split(' ').filter(Boolean));
	const setB = new Set(b.split(' ').filter(Boolean));
	if (setA.size === 0 || setB.size === 0) return 0;
	let shared = 0;
	for (const token of setA) if (setB.has(token)) shared += 1;
	return shared / Math.min(setA.size, setB.size);
}

/**
 * Scores a search candidate against the wanted artist/title (0–100).
 * Title contributes up to 60, artist up to 40; unrelated hits score low.
 */
export function scoreCandidate(
	wantTitle: string,
	wantArtists: string[],
	candTitle: string,
	candArtist: string
): number {
	const wantCore = titleCore(wantTitle);
	const candCore = titleCore(candTitle);

	let titleScore = 0;
	if (wantCore && wantCore === candCore) titleScore = 60;
	else if (wantCore && candCore && (candCore.includes(wantCore) || wantCore.includes(candCore))) titleScore = 35;
	else titleScore = tokenOverlap(wantCore, candCore) * 30;

	let artistScore = 0;
	const candArtistNorm = normalizeForMatch(candArtist);
	for (const want of wantArtists) {
		const wantNorm = normalizeForMatch(want);
		if (!wantNorm || !candArtistNorm) continue;
		if (wantNorm === candArtistNorm || candArtistNorm.includes(wantNorm) || wantNorm.includes(candArtistNorm)) {
			artistScore = 40;
			break;
		}
		artistScore = Math.max(artistScore, tokenOverlap(wantNorm, candArtistNorm) * 40);
	}
	if (wantArtists.length === 0) artistScore = 40;

	return Math.round(titleScore + artistScore);
}

async function getJson(fetchFn: FetchLike, url: string, init?: Parameters<FetchLike>[1]): Promise<unknown> {
	const response = await fetchFn(url, {
		...init,
		headers: { accept: 'application/json', ...(init?.headers ?? {}) },
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
	if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
	return response.json();
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
	return value !== null && typeof value === 'object' && !Array.isArray(value)
		? (value as Record<string, unknown>)
		: undefined;
}

/** Title/artist from a platform oEmbed endpoint, where one exists. */
async function oEmbedSong(fetchFn: FetchLike, seedUrl: string): Promise<{ title?: string; artist?: string }> {
	const platform = platformForUrl(seedUrl);
	const endpoints: Record<string, string> = {
		soundcloud: `https://soundcloud.com/oembed?url=${encodeURIComponent(seedUrl)}&format=json`,
		spotify: `https://open.spotify.com/oembed?url=${encodeURIComponent(seedUrl)}`,
		youtube: `https://www.youtube.com/oembed?url=${encodeURIComponent(seedUrl)}&format=json`
	};
	const endpoint = platform ? endpoints[platform] : undefined;
	if (!endpoint) return {};

	const data = asRecord(await getJson(fetchFn, endpoint));
	const title = typeof data?.title === 'string' ? data.title : undefined;
	const author = typeof data?.author_name === 'string' ? data.author_name : undefined;

	// SoundCloud titles look like "critic (elluzion remix) by elluzion".
	if (platform === 'soundcloud' && title) {
		const byIndex = title.lastIndexOf(' by ');
		if (byIndex > 0)
			return { title: title.slice(0, byIndex).trim(), artist: author ?? title.slice(byIndex + 4).trim() };
	}
	return { title, artist: author };
}

type SonglinkResult = { links: DiscoveredLink[]; title?: string; artist?: string };

async function expandViaSonglink(fetchFn: FetchLike, seedUrl: string, apiKey: string): Promise<SonglinkResult> {
	const data = asRecord(
		await getJson(
			fetchFn,
			`https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(seedUrl)}&key=${encodeURIComponent(apiKey)}`
		)
	);
	const linksByPlatform = asRecord(data?.linksByPlatform);
	const links: DiscoveredLink[] = [];
	for (const [key, platform] of Object.entries(SONG_LINK_PLATFORMS)) {
		const url = asRecord(linksByPlatform?.[key])?.url;
		if (isHttpsUrl(url)) links.push({ platform, url, source: 'songlink' });
	}

	const entities = asRecord(data?.entitiesByPlatform);
	const entity = asRecord(entities?.spotify) ?? asRecord(entities?.soundcloud) ?? asRecord(entities?.youtube);
	return {
		links,
		title: typeof entity?.title === 'string' ? entity.title : undefined,
		artist: typeof entity?.artistName === 'string' ? entity.artistName : undefined
	};
}

function toCandidate(
	wantTitle: string,
	wantArtists: string[],
	cand: { title: unknown; artist: unknown; url: unknown },
	platform: StreamingPlatformId,
	source: LinkSource
): Candidate | undefined {
	if (typeof cand.title !== 'string' || typeof cand.artist !== 'string' || !isHttpsUrl(cand.url)) return undefined;
	const score = scoreCandidate(wantTitle, wantArtists, cand.title, cand.artist);
	if (score < MIN_MATCH_SCORE) return undefined;
	// A title-only match (no/unknown artist) must be an exact core match.
	const wantCore = titleCore(wantTitle);
	const exactTitle = wantCore !== '' && wantCore === titleCore(cand.title);
	if (wantArtists.length === 0 && !exactTitle) return undefined;
	return { title: cand.title, artist: cand.artist, url: cand.url, platform, source, score };
}

async function searchItunes(fetchFn: FetchLike, title: string, artists: string[]): Promise<Candidate[]> {
	const term = encodeURIComponent([...artists, title].join(' '));
	const data = asRecord(await getJson(fetchFn, `https://itunes.apple.com/search?term=${term}&entity=song&limit=10`));
	const results = Array.isArray(data?.results) ? data.results : [];
	return results.flatMap((entry) => {
		const record = asRecord(entry);
		const candidate = record
			? toCandidate(
					title,
					artists,
					{ title: record.trackName, artist: record.artistName, url: record.trackViewUrl },
					'apple-music',
					'itunes'
				)
			: undefined;
		return candidate ? [candidate] : [];
	});
}

async function searchDeezer(fetchFn: FetchLike, title: string, artists: string[]): Promise<Candidate[]> {
	const queries = artists[0] ? [`artist:"${artists[0]}" track:"${title}"`, `${artists.join(' ')} ${title}`] : [title];
	for (const query of queries) {
		const data = asRecord(await getJson(fetchFn, `https://api.deezer.com/search?q=${encodeURIComponent(query)}`));
		const results = Array.isArray(data?.data) ? data.data : [];
		const candidates = results.flatMap((entry) => {
			const record = asRecord(entry);
			const candidate = record
				? toCandidate(
						title,
						artists,
						{ title: record.title, artist: asRecord(record.artist)?.name, url: record.link },
						'deezer',
						'deezer'
					)
				: undefined;
			return candidate ? [candidate] : [];
		});
		if (candidates.length > 0) return candidates;
	}
	return [];
}

async function searchSpotify(
	fetchFn: FetchLike,
	title: string,
	artists: string[],
	clientId: string,
	clientSecret: string
): Promise<Candidate[]> {
	const tokenData = asRecord(
		await getJson(fetchFn, 'https://accounts.spotify.com/api/token', {
			method: 'POST',
			headers: {
				'content-type': 'application/x-www-form-urlencoded',
				authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`
			},
			body: 'grant_type=client_credentials'
		})
	);
	const token = typeof tokenData?.access_token === 'string' ? tokenData.access_token : undefined;
	if (!token) throw new Error('Spotify token request returned no access token');

	const query = encodeURIComponent(`${artists[0] ? `artist:${artists[0]} ` : ''}track:${title}`);
	const data = asRecord(
		await getJson(fetchFn, `https://api.spotify.com/v1/search?q=${query}&type=track,album&limit=10`, {
			headers: { authorization: `Bearer ${token}` }
		})
	);
	const sectionItems = (section: unknown): unknown[] => {
		const items = asRecord(section)?.items;
		return Array.isArray(items) ? items : [];
	};
	const items = [...sectionItems(data?.tracks), ...sectionItems(data?.albums)];
	return items.flatMap((entry) => {
		const record = asRecord(entry);
		const artistNames = Array.isArray(record?.artists)
			? record.artists.flatMap((a) => (typeof asRecord(a)?.name === 'string' ? [asRecord(a)?.name as string] : []))
			: [];
		const candidate = record
			? toCandidate(
					title,
					artists,
					{ title: record.name, artist: artistNames.join(' & '), url: asRecord(record.external_urls)?.spotify },
					'spotify',
					'spotify'
				)
			: undefined;
		return candidate ? [candidate] : [];
	});
}

async function searchSoundcloud(
	fetchFn: FetchLike,
	title: string,
	artists: string[],
	clientId: string
): Promise<Candidate[]> {
	const query = encodeURIComponent([...artists, title].join(' '));
	const data = await getJson(
		fetchFn,
		`https://api.soundcloud.com/tracks?q=${query}&client_id=${encodeURIComponent(clientId)}&limit=10`
	);
	const results = Array.isArray(data) ? data : [];
	return results.flatMap((entry) => {
		const record = asRecord(entry);
		const candidate = record
			? toCandidate(
					title,
					artists,
					{ title: record.title, artist: asRecord(record.user)?.username, url: record.permalink_url },
					'soundcloud',
					'soundcloud'
				)
			: undefined;
		return candidate ? [candidate] : [];
	});
}

function bestOf(candidates: Candidate[]): Candidate | undefined {
	return candidates.reduce<Candidate | undefined>(
		(best, cand) => (!best || cand.score > best.score ? cand : best),
		undefined
	);
}

/**
 * Finds the important streaming links for a song, from a seed URL
 * (SoundCloud/Spotify/…) or from artist name + track title.
 */
export async function findSongLinks(
	input: LinkDiscoveryInput,
	deps: LinkFinderDeps = {}
): Promise<LinkDiscoveryResult> {
	const fetchFn = deps.fetch ?? fetch;
	const env = deps.env ?? process.env;
	const warnings: string[] = [];

	let seedUrl: string | undefined;
	let title: string | undefined;
	let artists: string[] = [];
	const discovered: DiscoveredLink[] = [];

	if ('url' in input) {
		const url = input.url.trim();
		if (!isHttpsUrl(url)) throw new InvalidLinkInputError('Seed link must be a valid https:// URL.');
		const platform = platformForUrl(url);
		if (!platform) {
			throw new InvalidLinkInputError(
				'Seed link is not a recognized streaming platform (SoundCloud, Spotify, Apple Music, Deezer, YouTube, Tidal, Amazon Music, Pandora).'
			);
		}
		seedUrl = url;
		discovered.push({ platform, url, source: 'seed' });

		try {
			const song = await oEmbedSong(fetchFn, seedUrl);
			title = song.title;
			artists = song.artist ? [song.artist] : [];
		} catch (error) {
			warnings.push(
				`Could not resolve the seed link's title/artist (${error instanceof Error ? error.message : 'oEmbed failed'}).`
			);
		}
	} else {
		title = input.title.trim();
		artists = input.artists.map((a) => a.trim()).filter(Boolean);
		if (!title) throw new InvalidLinkInputError('A track title is required.');
		if (artists.length === 0) throw new InvalidLinkInputError('At least one artist name is required.');
	}

	// Catalog search: fills the platforms Songlink (below) may not return and
	// is the only expansion path when no Songlink key is configured.
	const searchSources: { name: string; run: () => Promise<Candidate[]> }[] = [
		{ name: 'iTunes', run: () => searchItunes(fetchFn, title ?? '', artists) },
		{ name: 'Deezer', run: () => searchDeezer(fetchFn, title ?? '', artists) }
	];
	if (env.SPOTIFY_CLIENT_ID && env.SPOTIFY_CLIENT_SECRET) {
		searchSources.push({
			name: 'Spotify',
			run: () =>
				searchSpotify(
					fetchFn,
					title ?? '',
					artists,
					env.SPOTIFY_CLIENT_ID as string,
					env.SPOTIFY_CLIENT_SECRET as string
				)
		});
	}
	if (env.SOUNDCLOUD_CLIENT_ID) {
		searchSources.push({
			name: 'SoundCloud',
			run: () => searchSoundcloud(fetchFn, title ?? '', artists, env.SOUNDCLOUD_CLIENT_ID as string)
		});
	}

	const picked: Candidate[] = [];
	if (title) {
		const settled = await Promise.allSettled(searchSources.map((s) => s.run()));
		settled.forEach((result, index) => {
			if (result.status === 'fulfilled') {
				const best = bestOf(result.value);
				if (best) picked.push(best);
			} else {
				warnings.push(
					`${searchSources[index].name} search failed (${result.reason instanceof Error ? result.reason.message : 'unknown error'}).`
				);
			}
		});
	}

	if (!seedUrl) {
		const best = bestOf(picked);
		if (!best) {
			throw new LinkNotFoundError(
				`No matching song found for "${artists.join(', ')} – ${title}" in the catalogs searched.`
			);
		}
		seedUrl = best.url;
	}

	// Cross-platform expansion of the resolved seed, when a key is configured.
	if (env.SONG_LINK_API_KEY) {
		try {
			const expanded = await expandViaSonglink(fetchFn, seedUrl, env.SONG_LINK_API_KEY);
			discovered.push(...expanded.links);
			title ??= expanded.title;
			if (artists.length === 0 && expanded.artist) artists = [expanded.artist];
		} catch (error) {
			warnings.push(`Songlink expansion failed (${error instanceof Error ? error.message : 'unknown error'}).`);
		}
	} else {
		warnings.push(
			'SONG_LINK_API_KEY is not configured — cross-platform expansion is limited to catalog search results.'
		);
	}

	for (const candidate of picked) {
		discovered.push({ platform: candidate.platform, url: candidate.url, source: candidate.source });
	}

	// One link per platform, seed/Songlink/search priority by insertion order.
	const byPlatform = new Map<StreamingPlatformId, DiscoveredLink>();
	for (const link of discovered) {
		if (!byPlatform.has(link.platform)) byPlatform.set(link.platform, link);
	}

	if (picked.length > 0 && bestOf(picked)?.score !== undefined && (bestOf(picked)?.score ?? 0) < 90) {
		warnings.push('Best catalog match was partial — verify the title/artist before publishing.');
	}

	return {
		seedUrl,
		title,
		artists,
		links: [...byPlatform.values()],
		warnings
	};
}
