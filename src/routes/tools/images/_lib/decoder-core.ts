import type { FallbackDecodeFormat } from './types.js';

export type DecodedPixels = {
	width: number;
	height: number;
	data: Uint8ClampedArray;
	/** EXIF orientation still to apply; 1 when already upright. */
	orientation: number;
};

export async function decodeFallback(buffer: ArrayBuffer, format: FallbackDecodeFormat): Promise<DecodedPixels> {
	return format === 'heif' ? decodeHeif(buffer) : decodeTiff(buffer);
}

type HeifModule = Awaited<ReturnType<typeof loadHeifModule>>;

async function loadHeifModule() {
	// Dynamic imports keep the wasm decoder out of the main bundle and only
	// download it when a HEIC/HEIF file actually needs it.
	const { default: loadLibHeif } = await import('libheif-js/libheif-wasm/libheif-bundle.mjs');
	const libheif = await loadLibHeif();
	// The wrapper frees the previous context on every decode, so reusing one
	// decoder keeps wasm memory bounded without touching its internals.
	const decoder = new libheif.HeifDecoder();
	return { decoder };
}

let heifModule: Promise<HeifModule> | undefined;

function getHeifModule() {
	heifModule ??= loadHeifModule().catch((error) => {
		heifModule = undefined;
		throw error;
	});
	return heifModule;
}

export async function decodeHeif(buffer: ArrayBuffer): Promise<DecodedPixels> {
	const images: ReturnType<HeifModule['decoder']['decode']> = [];

	try {
		const { decoder } = await getHeifModule();
		images.push(...decoder.decode(new Uint8Array(buffer)));
		if (images.length === 0) throw new Error('no images found');

		const primary =
			images.find((image) => image.is_primary()) ??
			images.reduce((largest, image) =>
				image.get_width() * image.get_height() > largest.get_width() * largest.get_height() ? image : largest
			);

		const width = primary.get_width();
		const height = primary.get_height();
		if (!width || !height) throw new Error('image has no dimensions');

		const data = new Uint8ClampedArray(width * height * 4);
		await new Promise<void>((resolve, reject) => {
			primary.display({ data, width, height }, (output) => {
				if (!output) {
					reject(new Error('image could not be rendered'));
					return;
				}
				resolve();
			});
		});

		return { width, height, data, orientation: 1 };
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`HEIC decode failed: ${message}`, { cause: error });
	} finally {
		for (const image of images) {
			try {
				image.free();
			} catch {
				// Releasing a partially decoded handle must not mask the real error.
			}
		}
	}
}

type TiffIfd = import('utif').UtifIfd;

export async function decodeTiff(buffer: ArrayBuffer): Promise<DecodedPixels> {
	try {
		const { default: UTIF } = await import('utif');
		const ifds = UTIF.decode(buffer);
		const candidates = collectIfds(ifds)
			.filter((ifd) => tagNumber(ifd.t256) > 0 && tagNumber(ifd.t257) > 0)
			.sort((a, b) => tagNumber(b.t256) * tagNumber(b.t257) - tagNumber(a.t256) * tagNumber(a.t257));

		let page: TiffIfd | undefined;
		let rgba: Uint8Array | undefined;
		let lastError: unknown;

		for (const candidate of candidates) {
			try {
				UTIF.decodeImage(buffer, candidate, ifds);
				if (!candidate.width || !candidate.height || !candidate.data) continue;
				const pixels = UTIF.toRGBA8(candidate);
				if (pixels.length < candidate.width * candidate.height * 4) continue;
				page = candidate;
				rgba = pixels;
				break;
			} catch (error) {
				lastError = error;
			}
		}

		if (!page?.width || !page.height || !rgba) {
			throw new Error('image could not be decoded', { cause: lastError });
		}

		const data =
			rgba instanceof Uint8ClampedArray ? rgba : new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength);

		return {
			width: page.width,
			height: page.height,
			data,
			orientation: normalizeOrientation(tagNumber(page.t274))
		};
	} catch (error) {
		const message = error instanceof Error ? error.message : String(error);
		throw new Error(`TIFF decode failed: ${message}`, { cause: error });
	}
}

function collectIfds(ifds: TiffIfd[]) {
	const all = [...ifds];
	for (const ifd of ifds) {
		if (Array.isArray(ifd.subIFD)) all.push(...ifd.subIFD);
	}
	return all;
}

function tagNumber(value: unknown) {
	if (typeof value === 'number') return value;
	if (Array.isArray(value) && typeof value[0] === 'number') return value[0];
	return 0;
}

function normalizeOrientation(value: number) {
	return Number.isInteger(value) && value >= 1 && value <= 8 ? value : 1;
}
