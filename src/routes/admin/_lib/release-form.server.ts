import type { ReleaseFormValues, ReleaseStatus } from '#types/admin.js';
import type { Release } from '#types/content.js';
import { asTrimmedString, type ReleaseInput } from '#lib/server/content-validation.js';

/** Builds form-shaped values from a server action's FormData. */
export function parseReleaseForm(formData: FormData): ReleaseFormValues {
	const downloadUrls = formData.getAll('downloadUrl').map((value) => asTrimmedString(value));
	const downloadEdits = formData.getAll('downloadEdit').map((value) => asTrimmedString(value));
	const downloadFormats = formData.getAll('downloadFormat').map((value) => asTrimmedString(value));

	return {
		title: asTrimmedString(formData.get('title')),
		permalink: asTrimmedString(formData.get('permalink')),
		genre: asTrimmedString(formData.get('genre')),
		releaseDate: asTrimmedString(formData.get('releaseDate')),
		label: asTrimmedString(formData.get('label')),
		tempo: asTrimmedString(formData.get('tempo')),
		key: asTrimmedString(formData.get('key')),
		artUrl: asTrimmedString(formData.get('artUrl')),
		type: asTrimmedString(formData.get('type')),
		artists: formData.getAll('artists').map((value) => asTrimmedString(value)),
		hiddenBeforeRelease: formData.get('hiddenBeforeRelease') === 'on',
		streamLinks: asTrimmedString(formData.get('streamLinks') ?? ''),
		downloads: downloadUrls.map((url, index) => ({
			url,
			edit: downloadEdits[index] ?? '',
			format: downloadFormats[index] === 'wav' ? 'wav' : 'mp3'
		}))
	};
}

export function formValuesToInput(values: ReleaseFormValues): ReleaseInput {
	return {
		title: values.title,
		permalink: values.permalink,
		genre: values.genre,
		releaseDate: values.releaseDate,
		label: values.label,
		tempo: values.tempo,
		key: values.key,
		artUrl: values.artUrl,
		type: values.type,
		artists: values.artists,
		hiddenBeforeRelease: values.hiddenBeforeRelease,
		streamLinks: values.streamLinks,
		downloads: values.downloads
	};
}

export function formValuesFromRelease(release: Release): ReleaseFormValues {
	return {
		title: release.title,
		permalink: release.permalink,
		genre: release.genre,
		releaseDate: release.releaseDate,
		label: release.label ?? '',
		tempo: release.tempo === null ? '' : String(release.tempo),
		key: release.key ?? '',
		artUrl: release.artUrl,
		type: release.type ?? '',
		artists: [...release.artists],
		hiddenBeforeRelease: release.hiddenBeforeRelease,
		streamLinks: release.streamLinks.join('\n'),
		downloads: release.downloads.map((download) => ({ ...download }))
	};
}

/**
 * Mirrors the public visibility rule (`!hiddenBeforeRelease || releaseDate <= now`):
 * a hidden flag with a future date schedules the release; everything else is live.
 */
export function releaseStatus(release: Release, now: Date = new Date()): ReleaseStatus {
	if (!release.hiddenBeforeRelease) return 'published';
	const releaseDate = new Date(`${release.releaseDate}T00:00:00Z`);
	if (releaseDate.getTime() <= now.getTime()) return 'published';
	return 'scheduled';
}
