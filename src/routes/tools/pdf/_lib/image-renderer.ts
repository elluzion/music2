import { FallbackDecoder, detectFallbackFormat } from '../../images/_lib/fallback-decoder.js';
import { decodeSvg, isSvgFile, svgSize } from '../../_lib/svg.js';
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
export class ImagePageRenderer {
	private fallback: FallbackDecoder | undefined;

	/** Best-effort dimensions for the file list; the full decode happens at build time. */
	async probe(file: File): Promise<{ width: number; height: number } | undefined> {
		if (isSvgFile(file)) {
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
			const bitmap = await this.decode(file);
			const size = { width: bitmap.width, height: bitmap.height };
			bitmap.close();
			const format = extensionOf(file.name) === 'png' || file.type === 'image/png' ? 'png' : 'jpeg';
			return { bytes, format, ...size };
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
		const isSvg = isSvgFile(file);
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
		if (isSvgFile(file)) {
			try {
				return await decodeSvg(file);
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
