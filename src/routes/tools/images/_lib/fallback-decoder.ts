import type { FallbackDecodeFormat, FallbackDecodeRequest, FallbackDecodeResponse } from './types.js';

export type FallbackDecodeResult = {
	bitmap: ImageBitmap;
	width: number;
	height: number;
};

type Pending = {
	resolve: (result: FallbackDecodeResult) => void;
	reject: (error: Error) => void;
	format: FallbackDecodeFormat;
};

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);
const AVIF_BRANDS = new Set(['avif', 'avis']);

/**
 * Detects formats Chromium/Firefox cannot decode natively. AVIF is excluded on
 * purpose: libheif could read it, but the native pipeline is faster.
 */
export async function detectFallbackFormat(file: File): Promise<FallbackDecodeFormat | undefined> {
	const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase() ?? '';
	const mime = file.type.toLowerCase();
	const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());

	if (head.length >= 12 && fourcc(head, 4) === 'ftyp') {
		const brands = [fourcc(head, 8)];
		for (let offset = 16; offset + 4 <= head.length; offset += 4) {
			brands.push(fourcc(head, offset));
		}

		if (brands.some((brand) => AVIF_BRANDS.has(brand))) return undefined;
		if (brands.some((brand) => HEIF_BRANDS.has(brand))) return 'heif';
	}

	if (isTiffMagic(head)) return 'tiff';

	if (extension === 'heic' || extension === 'heif') return 'heif';
	if (extension === 'tif' || extension === 'tiff') return 'tiff';

	if (
		mime === 'image/heic' ||
		mime === 'image/heif' ||
		mime === 'image/heic-sequence' ||
		mime === 'image/heif-sequence'
	) {
		return 'heif';
	}
	if (mime === 'image/tiff') return 'tiff';

	return undefined;
}

function fourcc(bytes: Uint8Array, offset: number) {
	let value = '';
	for (let index = offset; index < offset + 4 && index < bytes.length; index += 1) {
		value += String.fromCharCode(bytes[index]).toLowerCase();
	}
	return value;
}

function isTiffMagic(head: Uint8Array) {
	if (head.length < 4) return false;
	const littleEndian = head[0] === 0x49 && head[1] === 0x49;
	const bigEndian = head[0] === 0x4d && head[1] === 0x4d;
	if (!littleEndian && !bigEndian) return false;

	const version = littleEndian ? head[2] | (head[3] << 8) : (head[2] << 8) | head[3];
	// 42 is classic TIFF, 43 is BigTIFF (reported so the decoder can try).
	return version === 42 || version === 43;
}

/**
 * Workers for HEIC/HEIF and TIFF fallback decoding. They are only created once
 * a file actually needs a decoder, and split so TIFF does not download libheif.
 */
export class FallbackDecoder {
	private workers = new Map<FallbackDecodeFormat, Worker>();
	private pending = new Map<number, Pending>();
	private nextId = 0;

	decode(buffer: ArrayBuffer, format: FallbackDecodeFormat): Promise<FallbackDecodeResult> {
		const worker = this.ensureWorker(format);
		const id = this.nextId++;

		return new Promise<FallbackDecodeResult>((resolve, reject) => {
			this.pending.set(id, { resolve, reject, format });
			const request: FallbackDecodeRequest = { id, format, buffer };
			worker.postMessage(request, [buffer]);
		});
	}

	private ensureWorker(format: FallbackDecodeFormat) {
		const existing = this.workers.get(format);
		if (existing) return existing;

		const worker =
			format === 'heif'
				? new Worker(new URL('./heif.worker.ts', import.meta.url), { type: 'module' })
				: new Worker(new URL('./tiff.worker.ts', import.meta.url), { type: 'module' });

		worker.onmessage = (event: MessageEvent<FallbackDecodeResponse>) => {
			const pending = this.pending.get(event.data.id);
			if (!pending) return;

			this.pending.delete(event.data.id);

			if ('error' in event.data) pending.reject(new Error(event.data.error));
			else pending.resolve(event.data);
		};

		worker.onerror = (event) => {
			const error = new Error(event.message || `The ${format} decoder stopped unexpectedly.`);
			for (const [id, pending] of this.pending) {
				if (pending.format !== format) continue;
				this.pending.delete(id);
				pending.reject(error);
			}
			worker.terminate();
			if (this.workers.get(format) === worker) this.workers.delete(format);
		};

		this.workers.set(format, worker);
		return worker;
	}

	dispose() {
		for (const worker of this.workers.values()) worker.terminate();
		this.workers.clear();

		for (const pending of this.pending.values()) pending.reject(new Error('The format decoder was closed.'));
		this.pending.clear();
	}
}
