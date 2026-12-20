import { canEncodeWebp, isHandheld } from './capabilities.js';
import type { FormatChoice, ImageJob, OutputFormat, SourceMeta } from './types.js';

export const OUTPUT_FORMATS: Record<OutputFormat, { label: string; extension: string }> = {
	jpeg: { label: 'JPG', extension: 'jpg' },
	png: { label: 'PNG', extension: 'png' },
	webp: { label: 'WebP', extension: 'webp' },
	avif: { label: 'AVIF', extension: 'avif' }
};

const ALL_FORMATS: { id: FormatChoice; label: string }[] = [
	...Object.entries(OUTPUT_FORMATS).map(([id, format]) => ({
		id: id as OutputFormat,
		label: format.label
	})),
	{ id: 'source', label: 'Source' }
];

export const FORMAT_CHOICES = ALL_FORMATS.filter((choice) => choice.id !== 'webp' || canEncodeWebp());

export const RAW_EXTENSIONS = [
	'arw',
	'sr2',
	'srf',
	'cr2',
	'cr3',
	'nef',
	'nrw',
	'dng',
	'raf',
	'orf',
	'rw2',
	'pef',
	'srw',
	'raw',
	'rwl',
	'3fr',
	'erf',
	'kdc',
	'mrw',
	'x3f',
	'mef',
	'mos',
	'iiq',
	'cap',
	'dcr'
] as const;

const RAW_SET = new Set<string>(RAW_EXTENSIONS);

export const IMAGE_EXTENSIONS = [
	'jpg',
	'jpeg',
	'png',
	'webp',
	'avif',
	'gif',
	'bmp',
	'tif',
	'tiff',
	'svg',
	'heic',
	'heif',
	'ico',
	'jxl'
] as const;

export const ACCEPTED_INPUT = [
	'image/*',
	...RAW_EXTENSIONS.map((extension) => `.${extension}`),
	...IMAGE_EXTENSIONS.map((extension) => `.${extension}`)
].join(',');

export const MAX_FILE_SIZE = 300 * 1024 * 1024;
export const MAX_FILES = isHandheld ? 25 : 100;

export function extensionOf(name: string) {
	const match = /\.([^.]+)$/.exec(name);
	return match ? match[1].toLowerCase() : '';
}

let idCounter = 0;

/**
 * `crypto.randomUUID` only exists in secure contexts, and the site is also
 * reachable over plain http while developing on another device.
 */
export function createJobId() {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}

	idCounter += 1;
	return `image-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function isRawFile(file: File) {
	return RAW_SET.has(extensionOf(file.name));
}

export function isSupportedInput(file: File) {
	const extension = extensionOf(file.name);
	return (
		file.type.startsWith('image/') ||
		RAW_SET.has(extension) ||
		(IMAGE_EXTENSIONS as readonly string[]).includes(extension)
	);
}

export function sourceFormatLabel(file: File) {
	const extension = extensionOf(file.name);

	if (RAW_SET.has(extension)) return extension.toUpperCase();
	if (extension === 'jpg' || extension === 'jpeg') return 'JPEG';
	if (extension === 'tif' || extension === 'tiff') return 'TIFF';
	if (extension === 'heic' || extension === 'heif') return 'HEIC';
	if (extension === 'svg') return 'SVG';
	if (extension) return extension.toUpperCase();

	if (file.type === 'image/jpeg') return 'JPEG';
	if (file.type === 'image/png') return 'PNG';
	if (file.type === 'image/webp') return 'WEBP';
	if (file.type === 'image/avif') return 'AVIF';
	if (file.type.startsWith('image/')) return file.type.slice(6).toUpperCase();

	return 'IMAGE';
}

/** Maps a "keep the source format" choice onto a format the export can write. */
export function resolveOutputFormat(choice: FormatChoice, job: Pick<ImageJob, 'extension'>): OutputFormat {
	if (choice !== 'source') return choice;

	switch (job.extension) {
		case 'jpg':
		case 'jpeg':
			return 'jpeg';
		case 'png':
			return 'png';
		case 'webp':
			return canEncodeWebp() ? 'webp' : 'jpeg';
		case 'avif':
			return 'avif';
		case 'gif':
		case 'bmp':
		case 'tif':
		case 'tiff':
		case 'svg':
			return 'png';
		default:
			return 'jpeg';
	}
}

export function outputFileName(name: string, format: OutputFormat) {
	const base = name.replace(/\.[^.]+$/, '') || 'image';
	return `${base}.${OUTPUT_FORMATS[format].extension}`;
}

export function formatBytes(bytes: number | undefined) {
	if (bytes === undefined || !Number.isFinite(bytes)) return '—';
	if (bytes < 1024) return `${Math.round(bytes)} B`;

	const units = ['KB', 'MB', 'GB'];
	let value = bytes / 1024;
	let unit = 0;

	while (value >= 1024 && unit < units.length - 1) {
		value /= 1024;
		unit += 1;
	}

	const digits = value < 10 ? 1 : 0;
	return `${value.toFixed(digits)} ${units[unit]}`;
}

export function formatDimensions(width: number | undefined, height: number | undefined) {
	if (!width || !height) return '—';
	return `${width.toLocaleString()} × ${height.toLocaleString()}`;
}

export function formatShutter(shutter: number | undefined) {
	if (!shutter || !Number.isFinite(shutter)) return undefined;
	if (shutter >= 1) return `${Number(shutter.toFixed(1))}s`;
	return `1/${Math.round(1 / shutter)}s`;
}

export function formatAperture(aperture: number | undefined) {
	if (!aperture || !Number.isFinite(aperture)) return undefined;
	return `f/${Number(aperture.toFixed(1))}`;
}

export function formatFocalLength(focalLength: number | undefined) {
	if (!focalLength || !Number.isFinite(focalLength)) return undefined;
	return `${Math.round(focalLength)}mm`;
}

export function metaSummary(meta: SourceMeta | undefined) {
	if (!meta) return [];

	return [
		meta.camera,
		meta.lens,
		formatFocalLength(meta.focalLength),
		formatAperture(meta.aperture),
		formatShutter(meta.shutter),
		meta.iso ? `ISO ${Math.round(meta.iso)}` : undefined
	].filter((part): part is string => Boolean(part));
}
