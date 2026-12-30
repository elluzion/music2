import { getSiteContent } from '#lib/helpers/content.server.js';
import { saveSiteSettings } from '#lib/server/content-repository.js';
import { validateSettingsInput } from '#lib/server/content-validation.js';
import type { SettingsFormValues } from '#types/admin.js';
import { fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';

function currentValues(): SettingsFormValues {
	const content = getSiteContent();
	return {
		playlistUrl: content.playlistUrl,
		socials: content.socials.map((social) => ({ platform: social.platform, href: social.href }))
	};
}

export const load: PageServerLoad = ({ url }) => {
	return {
		values: currentValues(),
		saved: url.searchParams.get('saved') === '1'
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const formData = await request.formData();
		const playlistUrl = String(formData.get('playlistUrl') ?? '');
		const platforms = formData.getAll('socialPlatform').map((value) => String(value));
		const hrefs = formData.getAll('socialHref').map((value) => String(value));
		const socials = platforms.map((platform, index) => ({ platform, href: hrefs[index] ?? '' }));

		const validation = validateSettingsInput({ playlistUrl, socials });
		if (!validation.ok) {
			return fail(400, { values: { playlistUrl, socials }, errors: validation.errors });
		}

		saveSiteSettings(validation.settings);
		redirect(303, '/admin/settings?saved=1');
	}
};
