import { FallbackDecoder, detectFallbackFormat } from '../../images/_lib/fallback-decoder.js';
import { extensionOf } from './formats.js';
import type { PdfSettings, RenderedImage } from './types.js';

/**
 * Turns any decodable image into bytes pdf-lib can embed (JPEG or PNG).
 *
 * JPG/PNG sources that need no rotation, resizing, or flattening are embedded
 * byte-for-byte, so a photo-to-PDF keeps its original quality. Everything else
 * goes through a canvas: rotation and EXIF orientation are baked in, the long
 * edge is capped when asked for, and transparency is flattened onto the matte.
 */
/** Reads EXIF orientation from a JPEG; defaults to 1 for non-JPEGs or missing EXIF. */
function jpegOrientation(bytes: Uint8Array) {
	if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return 1;

	let offset = 2;
	while (offset + 4 <= bytes.length) {
		if (bytes[offset] !== 0xff) {
			offset += 1;
			continue;
		}
		while (offset < bytes.length && bytes[offset] === 0xff) offset += 1;
		if (offset >= bytes.length) break;
		const marker = bytes[offset++];
		if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
		if (marker === 0xd9 || marker === 0xda) break;
		if (offset + 2 > bytes.length) break;

		const length = (bytes[offset] << 8) | bytes[offset + 1];
		if (length < 2 || offset + length > bytes.length) break;
		if (marker === 0xe1) {
			const orientation = readExifOrientation(bytes, offset + 2, offset + length);
			if (orientation !== undefined) return orientation;
		}
		offset += length;
	}

	return 1;
}

function readExifOrientation(bytes: Uint8Array, start: number, end: number) {
	if (end - start < 14) return undefined;
	// "Exif\0\0"
	if (
		bytes[start] !== 0x45 ||
		bytes[start + 1] !== 0x78 ||
		bytes[start + 2] !== 0x69 ||
		bytes[start + 3] !== 0x66 ||
		bytes[start + 4] !== 0 ||
		bytes[start + 5] !== 0
	) {
		return undefined;
	}

	const tiff = start + 6;
	if (end - tiff < 8) return undefined;
	const little = bytes[tiff] === 0x49 && bytes[tiff + 1] === 0x49;
	const big = bytes[tiff] === 0x4d && bytes[tiff + 1] === 0x4d;
	if (!little && !big) return undefined;

	const u16 = (at: number) => (little ? bytes[at] | (bytes[at + 1] << 8) : (bytes[at] << 8) | bytes[at + 1]);
	const u32 = (at: number) =>
		little
			? (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0
			: ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;

	if (u16(tiff + 2) !== 42) return undefined;
	const ifd = tiff + u32(tiff + 4);
	if (ifd < tiff || ifd + 2 > end) return undefined;

	const entries = u16(ifd);
	for (let index = 0; index < entries; index += 1) {
		const entry = ifd + 2 + index * 12;
		if (entry + 12 > end) break;
		if (u16(entry) !== 0x0112) continue;
		if (u16(entry + 2) !== 3 || u32(entry + 4) !== 1) return undefined;
		const value = u16(entry + 8);
		return value >= 1 && value <= 8 ? value : undefined;
	}

	return undefined;
}

export class ImagePageRenderer {
	private fallback: FallbackDecoder | undefined;

	/** Best-effort dimensions for the file list; the full decode happens at build time. */
	async probe(file: File): Promise<{ width: number; height: number } | undefined> {
		if (extensionOf(file.name) === 'svg' || file.type === 'image/svg+xml') {
			try {
				return svgSize(await file.text());
			} catch {
				return undefined;
			}
		}

		try {
			const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
			const size = { width: bitmap.width, height: bitmap.height };
			bitmap.close();
			return size;
		} catch {
			return undefined;
		}
	}

	async render(file: File, rotation: number, settings: PdfSettings): Promise<RenderedImage> {
		const needsResize = settings.maxEdge > 0 && (await this.longEdge(file)) > settings.maxEdge;

		if (!needsResize && rotation === 0 && isEmbeddable(file)) {
			const bytes = new Uint8Array(await file.arrayBuffer());
			const format = extensionOf(file.name) === 'png' || file.type === 'image/png' ? 'png' : 'jpeg';
			// pdf-lib ignores EXIF orientation, so rotated JPEGs must go through the canvas path.
			if (format !== 'jpeg' || jpegOrientation(bytes) === 1) {
				const bitmap = await this.decode(file);
				const size = { width: bitmap.width, height: bitmap.height };
				bitmap.close();
				return { bytes, format, ...size };
			}
		}

		const bitmap = await this.decode(file);
		try {
			const rendered = await this.rasterize(bitmap, file, rotation, settings);
			return {
				bytes: new Uint8Array(await (await rendered.blob()).arrayBuffer()),
				format: 'jpeg',
				width: rendered.width,
				height: rendered.height
			};
		} finally {
			bitmap.close();
		}
	}

	dispose() {
		this.fallback?.dispose();
		this.fallback = undefined;
	}

	private async longEdge(file: File) {
		const probed = await this.probe(file);
		return probed ? Math.max(probed.width, probed.height) : 0;
	}

	private async rasterize(bitmap: ImageBitmap, file: File, rotation: number, settings: PdfSettings) {
		const turns = ((Math.round(rotation / 90) % 4) + 4) % 4;
		const swapped = turns % 2 === 1;

		// SVG has no intrinsic pixel size worth keeping; rasterize it large.
		const isSvg = extensionOf(file.name) === 'svg' || file.type === 'image/svg+xml';
		const sourceLongEdge = Math.max(bitmap.width, bitmap.height);
		const targetLongEdge = settings.maxEdge > 0 ? settings.maxEdge : isSvg ? 1920 : sourceLongEdge;
		const scale = isSvg ? targetLongEdge / sourceLongEdge : Math.min(1, targetLongEdge / sourceLongEdge);
		const width = Math.max(1, Math.round(bitmap.width * scale));
		const height = Math.max(1, Math.round(bitmap.height * scale));
		const canvasWidth = swapped ? height : width;
		const canvasHeight = swapped ? width : height;

		const canvas = new OffscreenCanvas(canvasWidth, canvasHeight);
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas is unavailable.');

		context.fillStyle = settings.matte;
		context.fillRect(0, 0, canvasWidth, canvasHeight);
		context.imageSmoothingEnabled = true;
		context.imageSmoothingQuality = 'high';
		context.translate(canvasWidth / 2, canvasHeight / 2);
		context.rotate((turns * Math.PI) / 2);
		context.drawImage(bitmap, -width / 2, -height / 2, width, height);

		return {
			width: canvasWidth,
			height: canvasHeight,
			blob: () => canvas.convertToBlob({ type: 'image/jpeg', quality: settings.quality / 100 })
		};
	}

	/** Native decode first, then the `<img>` path, then HEIC/TIFF workers. */
	private async decode(file: File): Promise<ImageBitmap> {
		// `createImageBitmap` may rasterize SVG at a default size and aspect;
		// the element path rebuilds it at its viewBox size instead.
		if (extensionOf(file.name) === 'svg' || file.type === 'image/svg+xml') {
			try {
				return await this.decodeSvgThroughElement(file);
			} catch {
				// Fall through to the generic paths below.
			}
		}

		try {
			return await createImageBitmap(file, {
				imageOrientation: 'from-image',
				premultiplyAlpha: 'default',
				colorSpaceConversion: 'default'
			});
		} catch (nativeError) {
			try {
				return await this.decodeThroughElement(file);
			} catch (elementError) {
				const format = await detectFallbackFormat(file);
				if (!format) throw nativeError ?? elementError;

				const { bitmap } = await (this.fallback ??= new FallbackDecoder()).decode(await file.arrayBuffer(), format);
				return bitmap;
			}
		}
	}

	/** Rasterizes SVG at the size its width/height or viewBox declares. */
	private async decodeSvgThroughElement(file: File): Promise<ImageBitmap> {
		const size = svgSize(await file.text());
		const url = URL.createObjectURL(file);
		const image = new Image();
		image.decoding = 'async';

		try {
			image.src = url;
			await image.decode();

			const canvas = new OffscreenCanvas(size.width, size.height);
			const context = canvas.getContext('2d');
			if (!context) throw new Error('Canvas is unavailable.');

			context.drawImage(image, 0, 0, size.width, size.height);
			return canvas.transferToImageBitmap();
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	private async decodeThroughElement(file: File): Promise<ImageBitmap> {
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
}

function isEmbeddable(file: File) {
	return (
		['jpg', 'jpeg', 'png'].includes(extensionOf(file.name)) || file.type === 'image/jpeg' || file.type === 'image/png'
	);
}

/** Intrinsic SVG size in pixels: explicit dimensions win, then the viewBox aspect. */
function svgSize(text: string) {
	const tag = /<svg\b[^>]*>/i.exec(text)?.[0] ?? '';
	const px = (name: string) => {
		const match = new RegExp(`${name}\\s*=\\s*["']?([0-9]*\\.?[0-9]+)`).exec(tag);
		return match ? parseFloat(match[1]) : undefined;
	};

	const width = px('width');
	const height = px('height');
	if (width && height) return { width: Math.round(width), height: Math.round(height) };

	const viewBox = /viewBox\s*=\s*["']\s*([0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)/.exec(tag);
	if (viewBox) {
		const boxWidth = parseFloat(viewBox[3]);
		const boxHeight = parseFloat(viewBox[4]);
		const longEdge = 1920;
		const scale = longEdge / Math.max(boxWidth, boxHeight);
		return {
			width: Math.max(1, Math.round(boxWidth * scale)),
			height: Math.max(1, Math.round(boxHeight * scale))
		};
	}

	return { width: 1920, height: 1080 };
}
