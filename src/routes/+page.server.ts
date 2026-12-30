import { getAllSongs, getSiteContent } from '#lib/helpers/content.server.js';
import type { PageServerLoad } from './$types';

export const load = (async () => {
	const siteContent = getSiteContent();
	return {
		songs: getAllSongs('t200x200'),
		playlistUrl: siteContent.playlistUrl,
		socials: siteContent.socials
	};
}) satisfies PageServerLoad;
