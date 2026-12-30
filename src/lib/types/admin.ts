/** Form-shaped release values shared by admin pages and components. */
export type AdminDownloadValues = { url: string; edit: string; format: 'mp3' | 'wav' };

export type ReleaseFormValues = {
	title: string;
	permalink: string;
	genre: string;
	releaseDate: string;
	label: string;
	tempo: string;
	key: string;
	artUrl: string;
	type: string;
	artists: string[];
	hiddenBeforeRelease: boolean;
	streamLinks: string;
	downloads: AdminDownloadValues[];
};

export type ReleaseStatus = 'published' | 'scheduled' | 'hidden';

export type AdminSocialValues = { platform: string; href: string };

export type SettingsFormValues = {
	playlistUrl: string;
	socials: AdminSocialValues[];
};

export function emptyReleaseFormValues(): ReleaseFormValues {
	return {
		title: '',
		permalink: '',
		genre: '',
		releaseDate: new Date().toISOString().slice(0, 10),
		label: '',
		tempo: '',
		key: '',
		artUrl: '',
		type: '',
		artists: ['Elluzion'],
		hiddenBeforeRelease: false,
		streamLinks: '',
		downloads: []
	};
}
