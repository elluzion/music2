import { decodeSvg, isSvgFile } from '../../_lib/svg.js';
import { detectFallbackFormat, type FallbackDecoder } from './fallback-decoder.js';
import type { ResizeMode } from './types.js';

export type PreviewSet = {
	beforeUrl: string;
	thumbUrl: string;
};

/**
 * Decodes a normal image with the browser. The fallback through an `<img>`
 * covers SVG and a few browser quirks where `createImageBitmap(file)` refuses
 * a file it can still render. HEIC/HEIF and TIFF use the lazy worker decoder
 * when the browser itself cannot read them.
 */
export async function decodeStandard(file: File, fallback?: FallbackDecoder): Promise<ImageBitmap> {
	// Browsers rasterize SVG through `createImageBitmap` at a default size
	// instead of the declared width/height or viewBox; decode it explicitly.
	if (isSvgFile(file)) {
		try {
			return await decodeSvg(file);
		} catch {
			// Fall through to the generic decoders below.
		}
	}

	let nativeError: unknown;

	try {
		return await createImageBitmap(file, {
			imageOrientation: 'from-image',
			premultiplyAlpha: 'default',
			colorSpaceConversion: 'default'
		});
	} catch (error) {
		nativeError = error;
	}

	try {
		return await decodeThroughElement(file);
	} catch (elementError) {
		const format = await detectFallbackFormat(file);
		if (!format || !fallback) throw nativeError ?? elementError;

		const { bitmap } = await fallback.decode(await file.arrayBuffer(), format);
		return bitmap;
	}
}

async function decodeThroughElement(file: File): Promise<ImageBitmap> {
	const url = URL.createObjectURL(file);
	const image = new Image();
	image.decoding = 'async';

	try {
		image.src = url;
		await image.decode();

		const width = image.naturalWidth || image.width || 1024;
		const height = image.naturalHeight || image.height || 1024;
		const canvas = new OffscreenCanvas(width, height);
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas is unavailable.');

		context.drawImage(image, 0, 0, width, height);
		return canvas.transferToImageBitmap();
	} finally {
		URL.revokeObjectURL(url);
	}
}

/**
 * Builds a small, browser-displayable version of the source for the result
 * preview. RAW files cannot be shown by an `<img>` directly, so this is also
 * the "before" image for them.
 */
export async function buildPreviews(bitmap: ImageBitmap): Promise<PreviewSet> {
	const [before, thumb] = await Promise.all([
		renderPreview(bitmap, 1600, 'image/webp', 0.9),
		renderPreview(bitmap, 180, 'image/webp', 0.72)
	]);

	return {
		beforeUrl: URL.createObjectURL(before),
		thumbUrl: URL.createObjectURL(thumb)
	};
}

/**
 * Samples a downscaled copy so the preview only shows the transparency
 * checkerboard when there is actually something transparent.
 */
export async function detectAlpha(bitmap: ImageBitmap): Promise<boolean> {
	const size = 48;
	const canvas = new OffscreenCanvas(size, size);
	const context = canvas.getContext('2d', { willReadFrequently: true });
	if (!context) return false;

	context.drawImage(bitmap, 0, 0, size, size);
	const data = context.getImageData(0, 0, size, size).data;

	for (let index = 3; index < data.length; index += 4) {
		if (data[index] < 250) return true;
	}

	return false;
}

async function renderPreview(bitmap: ImageBitmap, maxEdge: number, type: string, quality: number) {
	const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
	const width = Math.max(1, Math.round(bitmap.width * scale));
	const height = Math.max(1, Math.round(bitmap.height * scale));
	const canvas = new OffscreenCanvas(width, height);
	const context = canvas.getContext('2d');

	if (!context) throw new Error('Canvas is unavailable.');

	context.imageSmoothingEnabled = true;
	context.imageSmoothingQuality = 'high';
	context.drawImage(bitmap, 0, 0, width, height);

	const blob = await canvas.convertToBlob({ type, quality });
	// Browsers that cannot write WebP fall back to PNG without telling us.
	return blob.type === type ? blob : canvas.convertToBlob({ type: 'image/png' });
}

export function computeOutputSize(
	width: number,
	height: number,
	resizeMode: ResizeMode,
	maxEdge: number,
	percent: number
) {
	if (resizeMode === 'none') return { width, height };

	const scale =
		resizeMode === 'longest'
			? Math.min(1, Math.max(1, maxEdge) / Math.max(width, height))
			: Math.min(1, Math.max(1, Math.min(100, percent)) / 100);

	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale))
	};
}
