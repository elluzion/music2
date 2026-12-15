import LibRaw, { type Metadata } from 'libraw-wasm-nothread';
import type { SourceMeta } from './types.js';

export type RawOptions = {
	halfSize: boolean;
	cameraWb: boolean;
};

export type RawDecodeResult = {
	bitmap: ImageBitmap;
	meta: SourceMeta;
};

/** Pixels per conversion band; keeps the RGBA scratch buffer around 16 MB. */
const BAND_PIXELS = 4 * 1024 * 1024;

/**
 * Decodes a camera RAW file with LibRaw in its own worker. The package is the
 * single-threaded build, so the tool does not need cross-origin isolation and
 * the rest of the site keeps its normal headers.
 */
export async function decodeRaw(file: File, options: RawOptions): Promise<RawDecodeResult> {
	const raw = new LibRaw();

	try {
		const buffer = await file.arrayBuffer();

		await raw.open(new Uint8Array(buffer), {
			halfSize: options.halfSize,
			useCameraWb: options.cameraWb,
			useCameraMatrix: options.cameraWb ? 1 : 0,
			outputColor: 1,
			outputBps: 8,
			userQual: 3,
			noAutoBright: false
		});

		const metadata = await raw.metadata();
		const image = await raw.imageData();

		if (!image || !image.width || !image.height) {
			throw new Error('LibRaw returned no image data.');
		}

		const bitmap = await toBitmap(image);

		return {
			bitmap,
			meta: toSourceMeta(metadata, image.width, image.height)
		};
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`RAW decode failed: ${message}`, { cause: error });
	} finally {
		raw.dispose();
	}
}

/**
 * LibRaw hands back packed RGB. Painting it band by band avoids allocating a
 * second full-size RGBA buffer next to a 40+ megapixel wasm image.
 */
async function toBitmap(image: { width: number; height: number; colors: number; data: Uint8Array | Uint16Array }) {
	const { width, height, colors, data } = image;
	const canvas = new OffscreenCanvas(width, height);
	const context = canvas.getContext('2d');

	if (!context) throw new Error('Canvas is unavailable.');

	const shift = data instanceof Uint16Array ? 8 : 0;
	const bandHeight = Math.max(1, Math.min(height, Math.floor(BAND_PIXELS / width)));

	for (let top = 0; top < height; top += bandHeight) {
		const rows = Math.min(bandHeight, height - top);
		const rgba = new Uint8ClampedArray(rows * width * 4);
		const start = top * width * colors;
		const end = start + rows * width * colors;
		let target = 0;

		if (colors >= 3) {
			for (let source = start; source < end; source += colors) {
				rgba[target++] = data[source] >> shift;
				rgba[target++] = data[source + 1] >> shift;
				rgba[target++] = data[source + 2] >> shift;
				rgba[target++] = colors >= 4 ? data[source + 3] >> shift : 255;
			}
		} else {
			for (let source = start; source < end; source += colors) {
				const value = data[source] >> shift;
				rgba[target++] = value;
				rgba[target++] = value;
				rgba[target++] = value;
				rgba[target++] = 255;
			}
		}

		context.putImageData(new ImageData(rgba, width, rows), 0, top);
	}

	return canvas.transferToImageBitmap();
}

function toSourceMeta(metadata: Metadata | undefined, width: number, height: number): SourceMeta {
	if (!metadata) return { width, height };

	const camera = [metadata.camera_make, metadata.camera_model].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();

	return {
		width,
		height,
		camera: camera || undefined,
		lens: metadata.lens?.Lens || undefined,
		iso: metadata.iso_speed || undefined,
		shutter: metadata.shutter || undefined,
		aperture: metadata.aperture || undefined,
		focalLength: metadata.focal_len || undefined
	};
}
