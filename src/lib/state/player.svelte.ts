import type { Song } from '#lib/types/song.js';

/**
 * The part of a song the global player needs. The audio element lives in the
 * layout, so this stays mounted while the page underneath changes.
 */
export interface PlayerTrack {
	id: number;
	title: string;
	artists: string;
	artUrl: string;
	fileUrl: string;
	linkTo?: string;
}

class Player {
	track = $state<PlayerTrack | null>(null);
	isPlaying = $state(false);
	isExpanded = $state(false);
	currentTime = $state(0);
	duration = $state(0);
	/** Hue of the current artwork, used to tint the player. */
	hue = $state<number | null>(null);

	/**
	 * Point the player at a release. Loading a different song resets the
	 * transport, but re-visiting the current song leaves playback untouched.
	 */
	setSong(song: Song) {
		if (!song.fileUrl || this.track?.id === song.id) return;

		this.track = {
			id: song.id,
			title: song.title,
			artists: song.artists.join(', '),
			artUrl: song.artUrl,
			fileUrl: song.fileUrl,
			linkTo: `/${song.permalink}`
		};
		this.hue = null;
		this.currentTime = 0;
		this.duration = 0;
		this.isPlaying = false;
	}

	/** Only accept artwork colours from the release that is loaded. */
	setHue(songId: number, hue: number) {
		if (this.track?.id === songId) this.hue = hue;
	}

	togglePlay() {
		if (!this.track) return;
		this.isPlaying = !this.isPlaying;
	}

	/** Stop playback and dismiss the player. */
	close() {
		this.track = null;
		this.isPlaying = false;
		this.isExpanded = false;
		this.currentTime = 0;
		this.duration = 0;
		this.hue = null;
	}
}

export const player = new Player();
