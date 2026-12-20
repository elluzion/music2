import { isHandheld } from './capabilities.js';
import type { PageSizeId, SourceKind } from './types.js';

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
	'ico'
] as const;

export const TEXT_EXTENSIONS = ['txt', 'md', 'markdown', 'csv', 'log', 'text'] as const;

const IMAGE_SET = new Set<string>(IMAGE_EXTENSIONS);
const TEXT_SET = new Set<string>(TEXT_EXTENSIONS);

export const ACCEPTED_INPUT = [
	'application/pdf',
	'.pdf',
	'image/*',
	...IMAGE_EXTENSIONS.map((extension) => `.${extension}`),
	'text/plain',
	...TEXT_EXTENSIONS.map((extension) => `.${extension}`)
].join(',');

/**
 * pdf-lib holds every source and the growing output in memory at once, so the
 * batch limits stay well below what the image tool allows.
 */
export const MAX_FILE_SIZE = 100 * 1024 * 1024;
export const MAX_FILES = isHandheld ? 25 : 50;
export const MAX_TOTAL_SIZE = isHandheld ? 80 * 1024 * 1024 : 200 * 1024 * 1024;
export const MAX_PAGES_PER_PDF = 1000;

export const PAGE_SIZES: Record<Exclude<PageSizeId, 'fit'>, { label: string; width: number; height: number }> = {
	a4: { label: 'A4', width: 595.28, height: 841.89 },
	letter: { label: 'Letter', width: 612, height: 792 }
};

/** Longest edge a `fit` image page may reach, in points. */
export const MAX_FIT_PAGE_EDGE = 2000;

export function extensionOf(name: string) {
	const match = /\.([^.]+)$/.exec(name);
	return match ? match[1].toLowerCase() : '';
}

let idCounter = 0;

/**
 * `crypto.randomUUID` only exists in secure contexts, and the site is also
 * reachable over plain http while developing on another device.
 */
export function createItemId() {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}

	idCounter += 1;
	return `pdf-${Date.now().toString(36)}-${idCounter.toString(36)}`;
}

export function classifyFile(file: File): SourceKind | undefined {
	const extension = extensionOf(file.name);

	if (file.type === 'application/pdf' || extension === 'pdf') return 'pdf';
	if (IMAGE_SET.has(extension) || file.type.startsWith('image/')) return 'image';
	if (TEXT_SET.has(extension) || file.type === 'text/plain' || file.type === 'text/markdown') return 'text';

	return undefined;
}

export function sourceFormatLabel(file: File, kind: SourceKind) {
	const extension = extensionOf(file.name);

	if (kind === 'pdf') return 'PDF';
	if (kind === 'text') return (extension || 'txt').toUpperCase();
	if (extension === 'jpg' || extension === 'jpeg') return 'JPEG';
	if (extension === 'tif' || extension === 'tiff') return 'TIFF';
	if (extension === 'heic' || extension === 'heif') return 'HEIC';
	if (extension) return extension.toUpperCase();

	if (file.type.startsWith('image/')) return file.type.slice(6).toUpperCase();
	return 'IMAGE';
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

export function pageCountLabel(pages: number) {
	return pages === 1 ? '1 page' : `${pages} pages`;
}

/** Slugifies the title (or falls back to the first file) into a safe file name. */
export function outputFileName(title: string, fallbackName: string) {
	const base = title.replace(/\.[^.]+$/, '');
	const slug = base
		.normalize('NFKD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 80);

	if (slug) return `${slug}.pdf`;

	const fromFile = fallbackName
		.replace(/\.[^.]+$/, '')
		.trim()
		.replace(/[\\/:*?"<>|]/g, '-');
	return `${fromFile || 'elluzion-document'}.pdf`;
}
