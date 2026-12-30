import { findSongLinks, InvalidLinkInputError, LinkNotFoundError } from '#lib/server/link-finder.js';
import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!locals.admin) return json({ message: 'Unauthorized' }, { status: 401 });

	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ message: 'Invalid JSON body.' }, { status: 400 });
	}
	const record = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
	const url = typeof record.url === 'string' ? record.url.trim() : '';
	const title = typeof record.title === 'string' ? record.title.trim() : '';
	const artists = Array.isArray(record.artists)
		? record.artists.filter((artist): artist is string => typeof artist === 'string')
		: [];

	try {
		const result = url ? await findSongLinks({ url }) : await findSongLinks({ artists, title });
		return json(result);
	} catch (error) {
		if (error instanceof InvalidLinkInputError) return json({ message: error.message }, { status: 400 });
		if (error instanceof LinkNotFoundError) return json({ message: error.message }, { status: 404 });
		return json({ message: 'Link discovery failed. Try again or add links manually.' }, { status: 502 });
	}
};
