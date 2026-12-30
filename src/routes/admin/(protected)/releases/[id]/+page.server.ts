import { AudioUploadError, removeAudioFile, saveAudioUpload } from '#lib/server/audio-upload.js';
import { deleteRelease, publicAssetExists, readContent, saveRelease } from '#lib/server/content-repository.js';
import { validateReleaseInput } from '#lib/server/content-validation.js';
import { error, fail, redirect } from '@sveltejs/kit';
import {
	formValuesFromRelease,
	formValuesToInput,
	parseReleaseForm,
	releaseStatus
} from '../../../_lib/release-form.server.js';
import type { Actions, PageServerLoad } from './$types';

function parseId(raw: string): number {
	const id = Number(raw);
	if (!Number.isInteger(id) || id <= 0) error(404, 'Release not found');
	return id;
}

export const load: PageServerLoad = ({ params, url }) => {
	const id = parseId(params.id);
	const release = readContent().releases.find((entry) => entry.id === id);
	if (!release) error(404, 'Release not found');

	return {
		values: formValuesFromRelease(release),
		status: releaseStatus(release),
		publicUrl: `/${release.permalink}`,
		audioUrl: release.audioUrl && publicAssetExists(release.audioUrl) ? release.audioUrl : null,
		saved: url.searchParams.get('saved') === '1'
	};
};

export const actions: Actions = {
	save: async ({ request, params }) => {
		const id = parseId(params.id);
		const content = readContent();
		const existing = content.releases.find((release) => release.id === id);
		if (!existing) error(404, 'Release not found');

		const formData = await request.formData();
		const values = parseReleaseForm(formData);
		const audio = formData.get('audio');
		const audioFile = audio instanceof File && audio.size > 0 ? audio : null;

		const validation = validateReleaseInput(formValuesToInput(values), {
			releases: content.releases,
			currentId: id,
			audioExists: (audioUrl) => (audioFile ? true : publicAssetExists(audioUrl))
		});

		if (!validation.ok) {
			return fail(400, { values, errors: validation.errors, warnings: validation.warnings });
		}

		if (validation.release.permalink !== existing.permalink) {
			return fail(400, {
				values,
				errors: { permalink: 'Permalink cannot be changed after creation.' },
				warnings: validation.warnings
			});
		}

		try {
			if (audioFile) await saveAudioUpload(existing.permalink, audioFile);
			saveRelease(validation.release);
		} catch (saveError) {
			if (saveError instanceof AudioUploadError) {
				return fail(400, {
					values,
					errors: { audioUrl: saveError.message },
					warnings: validation.warnings
				});
			}
			throw saveError;
		}

		redirect(303, `/admin/releases/${id}?saved=1`);
	},

	delete: async ({ request, params }) => {
		const id = parseId(params.id);
		const content = readContent();
		const existing = content.releases.find((release) => release.id === id);
		if (!existing) error(404, 'Release not found');

		const formData = await request.formData();
		const deleteAudio = formData.get('deleteAudio') === 'on';

		deleteRelease(id);
		if (deleteAudio) removeAudioFile(existing.permalink);
		redirect(303, '/admin?deleted=1');
	}
};
