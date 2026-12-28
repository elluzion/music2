import { getAllSongs } from '#lib/helpers/content.server.js';
import { SITE_URL } from '#lib/helpers/site.js';

export function GET() {
	const urls = [
		{ path: '/', lastmod: undefined },
		{ path: '/tools', lastmod: undefined },
		{ path: '/tools/analyzer', lastmod: undefined },
		{ path: '/tools/images', lastmod: undefined },
		{ path: '/tools/pdf', lastmod: undefined },
		...getAllSongs().map((song) => ({
			path: `/${song.permalink}`,
			lastmod: song.releaseDate.toISOString().slice(0, 10)
		}))
	];

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((url) => `  <url><loc>${SITE_URL}${url.path}</loc>${url.lastmod ? `<lastmod>${url.lastmod}</lastmod>` : ''}</url>`).join('\n')}
</urlset>`;

	return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
}
