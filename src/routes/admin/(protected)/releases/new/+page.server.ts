import { AudioUploadError, audioExists, removeAudioFile, saveAudioUpload } from '#lib/server/audio-upload.js';
import { readContent, saveRelease } from '#lib/server/content-repository.js';
import { nextReleaseId, validateReleaseInput } from '#lib/server/content-validation.js';
import { emptyReleaseFormValues } from '#types/admin.js';
import { fail, redirect } from '@sveltejs/kit';
import { formValuesToInput, parseReleaseForm } from '../../../_lib/release-form.server.js';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const content = readContent();
	return {
		values: emptyReleaseFormValues(),
		nextId: nextReleaseId(content.releases)
	};
};

export const actions: Actions = {
	default: async ({ request }) => {
		const formData = await request.formData();
		const values = parseReleaseForm(formData);
		const content = readContent();
		const audio = formData.get('audio');
		const audioFile = audio instanceof File && audio.size > 0 ? audio : null;

		const validation = validateReleaseInput(formValuesToInput(values), {
			releases: content.releases,
			audioExists: () => true
		});

		if (!validation.ok) {
			const errors = { ...validation.errors };
			if (!audioFile && !errors.audioUrl) {
				errors.audioUrl = 'A preview MP3 is required — upload one before saving.';
			}
			return fail(400, { values, errors, warnings: validation.warnings });
		}

		if (!audioFile) {
			return fail(400, {
				values,
				errors: { audioUrl: 'A preview MP3 is required — upload one before saving.' },
				warnings: validation.warnings
			});
		}

		const release = validation.release;
		const hadAudio = audioExists(release.permalink);
		try {
			await saveAudioUpload(release.permalink, audioFile);
			saveRelease(release);
		} catch (error) {
			if (!hadAudio) removeAudioFile(release.permalink);
			if (error instanceof AudioUploadError) {
				return fail(400, {
					values,
					errors: { audioUrl: error.message },
					warnings: validation.warnings
				});
			}
			throw error;
		}

		redirect(303, `/admin/releases/${release.id}?saved=1`);
	}
};
