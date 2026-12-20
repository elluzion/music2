import { canEncodeWebp, isHandheld } from './capabilities.js';
import type { Mode, Settings } from './types.js';

export const MODE_COPY: Record<Mode, { title: string; description: string }> = {
	convert: {
		title: 'Image converter',
		description: 'Photos and camera RAW into JPG, PNG, WebP or AVIF — on your device.'
	},
	compress: {
		title: 'Image compressor',
		description: 'Shrink photos by quality or to a target file size — on your device.'
	},
	resize: {
		title: 'Image resizer',
		description: 'Scale photos down to the size you need — on your device.'
	}
};

export function modeFromUrl(searchParams: { get: (key: string) => string | null }): Mode {
	const value = searchParams.get('mode');
	return value === 'compress' || value === 'resize' ? value : 'convert';
}

export function defaultsFor(current: Mode): Settings {
	const base: Settings = {
		format: 'jpeg',
		quality: 85,
		targetMode: false,
		targetKb: 500,
		resizeMode: 'none',
		maxEdge: 2560,
		percent: 50,
		rawHalfSize: isHandheld,
		cameraWb: true,
		matte: '#ffffff'
	};

	if (current === 'compress') {
		return { ...base, format: canEncodeWebp() ? 'webp' : 'jpeg', quality: 78 };
	}

	if (current === 'resize') {
		return { ...base, format: 'source', resizeMode: 'longest', maxEdge: 1920 };
	}

	return base;
}
