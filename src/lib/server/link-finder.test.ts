import { describe, expect, test } from 'bun:test';
import {
	findSongLinks,
	InvalidLinkInputError,
	LinkNotFoundError,
	platformForUrl,
	scoreCandidate,
	titleCore,
	type FetchLike
} from './link-finder.js';

const SC_SEED = 'https://soundcloud.com/3noxh/live-it-up';

function mockFetch(routes: [match: string, body: unknown][]): FetchLike {
	return async (input) => {
		const url = String(input);
		for (const [match, body] of routes) {
			if (url.includes(match)) return { ok: true, status: 200, json: async () => body };
		}
		throw new Error(`Unexpected fetch: ${url}`);
	};
}

const catalogs: [string, unknown][] = [
	[
		'itunes.apple.com/search',
		{
			results: [
				{
					trackName: 'Live It Up (Extended Mix)',
					artistName: '3noxh & Elluzion',
					trackViewUrl: 'https://music.apple.com/us/album/live-it-up-extended-mix/6774446785?i=6774446796'
				},
				{
					trackName: 'Live It Up',
					artistName: 'Someone Else',
					trackViewUrl: 'https://music.apple.com/us/album/other/1'
				}
			]
		}
	],
	[
		'api.deezer.com/search',
		{
			data: [
				{
					type: 'track',
					title: 'Live It Up',
					artist: { name: '3noxh' },
					link: 'https://www.deezer.com/track/123456'
				}
			]
		}
	]
];

describe('platformForUrl', () => {
	test('classifies streaming hosts', () => {
		expect(platformForUrl(SC_SEED)).toBe('soundcloud');
		expect(platformForUrl('https://open.spotify.com/track/abc')).toBe('spotify');
		expect(platformForUrl('https://music.apple.com/de/album/x/1')).toBe('apple-music');
		expect(platformForUrl('https://youtu.be/abc')).toBe('youtube');
		expect(platformForUrl('https://example.com/x')).toBeUndefined();
		expect(platformForUrl('not a url')).toBeUndefined();
	});
});

describe('matching', () => {
	test('titleCore strips mixes and single suffixes', () => {
		expect(titleCore('Live It Up (Extended Mix)')).toBe('live it up');
		expect(titleCore('Live It Up - Single')).toBe('live it up');
		expect(titleCore('critic (elluzion remix)')).toBe('critic');
	});

	test('scoreCandidate separates matches from unrelated hits', () => {
		expect(scoreCandidate('Live It Up', ['3noxh'], 'Live It Up (Extended Mix)', '3noxh & Elluzion')).toBe(100);
		expect(scoreCandidate('Live It Up', ['3noxh'], 'Live It Up', 'Someone Else')).toBe(60);
		expect(scoreCandidate('Live It Up', ['3noxh'], 'Try', 'P!nk')).toBeLessThan(60);
	});
});

describe('findSongLinks', () => {
	test('seed URL: keeps seed, resolves via oEmbed, fills from catalog search', async () => {
		const result = await findSongLinks(
			{ url: SC_SEED },
			{
				env: {},
				fetch: mockFetch([
					['soundcloud.com/oembed', { title: 'Live It Up by 3noxh', author_name: '3noxh' }],
					...catalogs
				])
			}
		);

		expect(result.seedUrl).toBe(SC_SEED);
		expect(result.title).toBe('Live It Up');
		expect(result.artists).toEqual(['3noxh']);
		expect(result.links).toEqual([
			{ platform: 'soundcloud', url: SC_SEED, source: 'seed' },
			{ platform: 'apple-music', url: expect.stringContaining('music.apple.com'), source: 'itunes' },
			{ platform: 'deezer', url: 'https://www.deezer.com/track/123456', source: 'deezer' }
		]);
		expect(result.warnings.join(' ')).toContain('SONG_LINK_API_KEY');
	});

	test('seed URL with Songlink key: expands cross-platform, seed wins its platform', async () => {
		const result = await findSongLinks(
			{ url: SC_SEED },
			{
				env: { SONG_LINK_API_KEY: 'test-key' },
				fetch: mockFetch([
					['soundcloud.com/oembed', { title: 'Live It Up by 3noxh', author_name: '3noxh' }],
					[
						'api.song.link',
						{
							linksByPlatform: {
								soundcloud: { url: 'https://soundcloud.com/other/duplicate' },
								spotify: { url: 'https://open.spotify.com/track/abc' },
								appleMusic: { url: 'https://music.apple.com/us/song/999' },
								youtube: { url: 'https://youtu.be/xyz' },
								someUnknownPlatform: { url: 'https://example.com/ignored' }
							},
							entitiesByPlatform: {}
						}
					],
					...catalogs
				])
			}
		);

		const byPlatform = new Map(result.links.map((l) => [l.platform, l]));
		expect(byPlatform.get('soundcloud')).toEqual({ platform: 'soundcloud', url: SC_SEED, source: 'seed' });
		expect(byPlatform.get('spotify')?.source).toBe('songlink');
		expect(byPlatform.get('apple-music')?.url).toBe('https://music.apple.com/us/song/999');
		expect(byPlatform.get('deezer')?.source).toBe('deezer');
		expect(byPlatform.has('youtube' as never)).toBe(true);
		expect(result.links.some((l) => l.url.includes('example.com'))).toBe(false);
	});

	test('artist + title: finds the song in the catalogs', async () => {
		const result = await findSongLinks(
			{ artists: ['3noxh'], title: 'Live It Up' },
			{ env: {}, fetch: mockFetch(catalogs) }
		);

		expect(result.title).toBe('Live It Up');
		expect(result.seedUrl).toBeDefined();
		expect(result.links.map((l) => l.platform).sort()).toEqual(['apple-music', 'deezer']);
	});

	test('artist + title with only unrelated hits throws LinkNotFoundError', async () => {
		const unrelated: [string, unknown][] = [
			[
				'itunes.apple.com/search',
				{ results: [{ trackName: 'Try', artistName: 'P!nk', trackViewUrl: 'https://music.apple.com/us/song/1' }] }
			],
			[
				'api.deezer.com/search',
				{ data: [{ title: 'Try', artist: { name: 'P!nk' }, link: 'https://www.deezer.com/track/1' }] }
			]
		];
		await expect(
			findSongLinks({ artists: ['3noxh'], title: 'Live It Up' }, { env: {}, fetch: mockFetch(unrelated) })
		).rejects.toBeInstanceOf(LinkNotFoundError);
	});

	test('upstream failures degrade to seed-only with warnings', async () => {
		const failing: FetchLike = async () => {
			throw new Error('network down');
		};
		const result = await findSongLinks({ url: SC_SEED }, { env: {}, fetch: failing });

		expect(result.links).toEqual([{ platform: 'soundcloud', url: SC_SEED, source: 'seed' }]);
		expect(result.warnings.length).toBeGreaterThan(0);
	});

	test('rejects invalid seeds', async () => {
		await expect(findSongLinks({ url: 'http://soundcloud.com/3noxh/live-it-up' })).rejects.toBeInstanceOf(
			InvalidLinkInputError
		);
		await expect(findSongLinks({ url: 'https://example.com/song' })).rejects.toBeInstanceOf(InvalidLinkInputError);
		await expect(findSongLinks({ artists: [], title: 'Live It Up' })).rejects.toBeInstanceOf(InvalidLinkInputError);
		await expect(findSongLinks({ artists: ['3noxh'], title: '  ' })).rejects.toBeInstanceOf(InvalidLinkInputError);
	});
});
