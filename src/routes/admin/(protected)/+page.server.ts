import { getSiteContent } from '#lib/helpers/content.server.js';
import { releaseStatus } from '../_lib/release-form.server.js';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const releases = getSiteContent()
		.releases.map((release) => ({
			...release,
			status: releaseStatus(release)
		}))
		.sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || b.id - a.id);

	return {
		releases,
		deleted: url.searchParams.get('deleted') === '1'
	};
};
