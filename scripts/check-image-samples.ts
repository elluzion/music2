/**
 * Regression checks for image decoding and Sony ARW lens correction.
 *
 * Run with: bun run check:samples [dir ...]
 * Small synthetic TIFF fixtures and a synthetic Sony correction run everywhere.
 * Real HEIC/TIFF files and the camera ARWs are optional: pass directories that
 * contain them (or set IMAGE_SAMPLES_DIR) to include those checks.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker as NodeWorker } from 'node:worker_threads';
import { deflateSync } from 'node:zlib';

import { decodeFallback, decodeHeif, decodeTiff } from '../src/routes/tools/images/_lib/decoder-core.js';
import { readSonyLensCorrection, renderCorrectedBitmap } from '../src/routes/tools/images/_lib/sony-lens.js';
import type { RawPixels } from '../src/routes/tools/images/_lib/sony-lens.js';
import type { SourceMeta } from '../src/routes/tools/images/_lib/types.js';

type RawOptions = { halfSize: boolean; cameraWb: boolean };
type RawDecodeResult = { bitmap: { width: number; height: number; pixels: Uint8ClampedArray }; meta: SourceMeta };
type DecodeRaw = (file: File, options: RawOptions) => Promise<RawDecodeResult>;

type RawSample = {
	file: string;
	lens: {
		distortion: number[];
		shading: number[];
		crop: { left: number; top: number; width: number; height: number } | null;
	};
	half: { width: number; height: number };
	full: { width: number; height: number };
	meta: SourceMeta;
	/** Lowest acceptable mean luminance in a corner tile; black corners fail. */
	minCorner: number;
};

const RAW_SAMPLES: RawSample[] = [
	{
		file: 'a6100-16mm.arw',
		lens: {
			distortion: [101, 0, -122, -266, -446, -640, -870, -1107, -1373, -1624, -1890],
			shading: [0, 64, 256, 640, 1280, 2112, 3392, 5440, 8000, 11072, 14656],
			crop: { left: 12, top: 12, width: 6000, height: 4000 }
		},
		half: { width: 3000, height: 2000 },
		full: { width: 6000, height: 4000 },
		meta: {
			width: 3000,
			height: 2000,
			camera: 'Sony ILCE-6100',
			lens: 'E PZ 16-50mm F3.5-5.6 OSS',
			iso: 100,
			shutter: 0.000625,
			aperture: 3.5,
			focalLength: 16
		},
		minCorner: 50
	},
	{
		file: 'zve10.arw',
		lens: {
			distortion: [21, 2, -22, -49, -84, -124, -168, -208, -247, -279, -305],
			shading: [0, 0, 128, 352, 736, 1184, 1920, 3200, 4768, 6528, 8384],
			crop: { left: 12, top: 12, width: 6000, height: 4000 }
		},
		half: { width: 3000, height: 1688 },
		full: { width: 6000, height: 3376 },
		meta: {
			width: 3000,
			height: 1688,
			camera: 'Sony ZV-E10',
			lens: 'E PZ 16-50mm F3.5-5.6 OSS',
			iso: 400,
			shutter: 0.02,
			aperture: 4.5,
			focalLength: 29
		},
		// This sample is a dark available-light frame; its corners are still not black.
		minCorner: 12
	},
	{
		file: 'test.arw',
		lens: {
			distortion: [-2, 3, 11, 24, 41, 64, 90, 119, 149, 182, 216, 250, 282, 309, 328, 334],
			shading: [0, 24, 112, 264, 464, 712, 1000, 1328, 1680, 2048, 2432, 2824, 3216, 3584, 3928, 4280],
			crop: null
		},
		half: { width: 3976, height: 2652 },
		full: { width: 7952, height: 5304 },
		meta: {
			width: 3976,
			height: 2652,
			camera: 'Sony ILCE-7RM2',
			lens: 'FE 55mm F1.8 ZA',
			iso: 1600,
			shutter: 0.016667,
			aperture: 8,
			focalLength: 55
		},
		minCorner: 80
	}
];

const FORMAT_DIMENSIONS: Record<string, { format: 'heif' | 'tiff'; width: number; height: number }> = {
	'example.heic': { format: 'heif', width: 1280, height: 854 },
	'sample.tif': { format: 'tiff', width: 1280, height: 855 },
	'thumb-16bit.tif': { format: 'tiff', width: 1616, height: 1080 }
};

class FakeImageData {
	constructor(
		public data: Uint8ClampedArray,
		public width: number,
		public height: number
	) {}
}

class FakeCanvas {
	width: number;
	height: number;
	pixels: Uint8ClampedArray;

	constructor(width: number, height: number) {
		this.width = width;
		this.height = height;
		this.pixels = new Uint8ClampedArray(width * height * 4);
	}

	getContext() {
		const { width, pixels } = this;
		return {
			putImageData(image: FakeImageData, dx: number, dy: number) {
				for (let y = 0; y < image.height; y += 1) {
					const source = y * image.width * 4;
					const target = ((dy + y) * width + dx) * 4;
					pixels.set(image.data.subarray(source, source + image.width * 4), target);
				}
			}
		};
	}

	transferToImageBitmap() {
		return { width: this.width, height: this.height, pixels: this.pixels };
	}
}

function installCanvasShim() {
	globalThis.ImageData = FakeImageData as unknown as typeof ImageData;
	globalThis.OffscreenCanvas = FakeCanvas as unknown as typeof OffscreenCanvas;
}

/** LibRaw's worker build needs Node's worker threads plus a file:// fetch shim. */
function installRawWorker() {
	const shimDir = mkdtempSync(join(tmpdir(), 'image-samples-'));
	const shimPath = join(shimDir, 'libraw-worker.mjs');
	const workerUrl = new URL('../node_modules/libraw-wasm-nothread/dist/worker.js', import.meta.url).href;
	const baseUrl = new URL('../node_modules/libraw-wasm-nothread/dist/', import.meta.url).href;

	writeFileSync(
		shimPath,
		`import { readFileSync } from 'node:fs';
import { parentPort } from 'node:worker_threads';
globalThis.self = globalThis;
globalThis.postMessage = (data, transfer) => parentPort.postMessage(data, transfer);
parentPort.on('message', (data) => globalThis.onmessage?.({ data }));
const base = ${JSON.stringify(baseUrl)};
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
	const href = String(url);
	const resolved = href.startsWith('file:') || href.startsWith('http') ? new URL(href) : new URL(href, base);
	if (resolved.protocol === 'file:') {
		const body = readFileSync(resolved);
		return new Response(body, { status: 200, headers: { 'content-type': resolved.pathname.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream' } });
	}
	return realFetch(resolved);
};
await import(${JSON.stringify(workerUrl)});
`
	);

	class NodeWorkerAdapter {
		private worker = new NodeWorker(shimPath);
		onmessage: ((event: { data: unknown }) => void) | null = null;
		onerror: ((event: { message: string }) => void) | null = null;

		constructor() {
			this.worker.on('message', (data) => this.onmessage?.({ data }));
			this.worker.on('error', (error) => this.onerror?.({ message: error.message }));
		}

		postMessage(data: unknown, transfer?: Transferable[]) {
			this.worker.postMessage(data, transfer);
		}

		terminate() {
			return this.worker.terminate();
		}
	}

	globalThis.Worker = NodeWorkerAdapter as unknown as typeof Worker;
	return shimDir;
}

function check(condition: unknown, message: string): asserts condition {
	if (!condition) throw new Error(message);
}

function approxEqual(a: number | undefined, b: number | undefined, tolerance = 1e-4) {
	return a !== undefined && b !== undefined && Math.abs(a - b) <= tolerance;
}

async function checkSyntheticTiff(dir: string) {
	const colors = createColorGrid(3, 2);
	const orientationFile = join(dir, 'orientation.tif');
	writeFileSync(orientationFile, makeTiff({ width: 3, height: 2, channels: 3, orientation: 6, colors }));
	const orientation = await decodeTiff(toArrayBuffer(readFileSync(orientationFile)));
	check(orientation.width === 3 && orientation.height === 2, 'TIFF orientation dimensions');
	check(orientation.orientation === 6, 'TIFF orientation tag not preserved');
	checkPixel(orientation, 0, 0, [255, 0, 0]);
	checkPixel(orientation, 2, 1, [255, 0, 255]);

	const alphaFile = join(dir, 'alpha.tif');
	const alphaColors = [
		[255, 0, 0, 255],
		[0, 255, 0, 128],
		[0, 0, 255, 0],
		[255, 255, 0, 255],
		[0, 255, 255, 255],
		[255, 0, 255, 255]
	];
	writeFileSync(alphaFile, makeTiff({ width: 2, height: 3, channels: 4, colors: alphaColors, extraSamples: 2 }));
	const alpha = await decodeTiff(toArrayBuffer(readFileSync(alphaFile)));
	check(alpha.width === 2 && alpha.height === 3, 'TIFF alpha dimensions');
	checkPixel(alpha, 1, 0, [0, 255, 0], 128);
	checkPixel(alpha, 0, 1, [0, 0, 255], 0);

	const deflateFile = join(dir, 'deflate.tif');
	writeFileSync(
		deflateFile,
		makeTiff({
			width: 3,
			height: 2,
			channels: 3,
			compression: 8,
			colors
		})
	);
	const deflate = await decodeTiff(toArrayBuffer(readFileSync(deflateFile)));
	check(deflate.width === 3 && deflate.height === 2, 'deflate TIFF dimensions');
	checkPixel(deflate, 1, 0, [0, 255, 0]);
	checkPixel(deflate, 2, 1, [255, 0, 255]);

	const rgb16File = join(dir, 'rgb16.tif');
	const deepColors = [
		[65535, 0, 0],
		[0, 65535, 0],
		[0, 0, 65535],
		[65535, 65535, 0],
		[0, 65535, 65535],
		[65535, 0, 65535]
	];
	writeFileSync(rgb16File, makeTiff({ width: 3, height: 2, channels: 3, bits: 16, colors: deepColors }));
	const deep = await decodeTiff(toArrayBuffer(readFileSync(rgb16File)));
	check(deep.width === 3 && deep.height === 2, '16-bit TIFF dimensions');
	checkPixel(deep, 0, 0, [255, 0, 0], 255, 4);
	checkPixel(deep, 2, 1, [255, 0, 255], 255, 4);

	const compressed = await decodeFallback(toArrayBuffer(readFileSync(deflateFile)), 'tiff');
	check(compressed.width === 3 && compressed.height === 2, 'TIFF fallback wrapper');
}

async function checkSyntheticSony() {
	const lensBuffer = makeSonyLensTiff({
		shadingSetting: 257,
		distortionSetting: 1,
		shading: [0, 64, 256, 640, 1280, 2112, 3392, 5440, 8000, 11072, 14656],
		distortion: [101, 0, -122, -266, -446, -640, -870, -1107, -1373, -1624, -1890],
		crop: { left: 12, top: 12, width: 6000, height: 4000 }
	});
	const parsed = readSonyLensCorrection(lensBuffer);
	check(parsed, 'Sony lens correction was not parsed from synthetic ARW');
	check(parsed.crop?.width === 6000 && parsed.crop.height === 4000, 'Sony crop size');
	check(parsed.distortion?.[0] === 101 && parsed.distortion[2] === -122, 'Sony distortion table');
	check(parsed.shading?.[0] === 0 && parsed.shading[1] === 64, 'Sony shading table');

	const off = readSonyLensCorrection(
		makeSonyLensTiff({
			shadingSetting: 0,
			distortionSetting: 0,
			shading: [],
			distortion: [],
			crop: { left: 0, top: 0, width: 6000, height: 4000 }
		})
	);
	check(off === null, 'Disabled Sony lens settings must not be applied');

	// A bright crop bordered by black raw pixels: if cropping/scaling maps outside
	// the crop, the output corners turn black again (the original ARW bug).
	const rawWidth = 96;
	const rawHeight = 72;
	const crop = { left: 8, top: 6, width: 80, height: 60 };
	const pixels = new Uint8Array(rawWidth * rawHeight * 3);
	for (let y = crop.top; y < crop.top + crop.height; y += 1) {
		for (let x = crop.left; x < crop.left + crop.width; x += 1) {
			const index = (y * rawWidth + x) * 3;
			pixels[index] = 170;
			pixels[index + 1] = 170;
			pixels[index + 2] = 170;
		}
	}
	const raw: RawPixels = { width: rawWidth, height: rawHeight, colors: 3, data: pixels };
	const bitmap = await renderCorrectedBitmap(raw, parsed, crop, rawWidth * rawHeight);
	check(bitmap.width === 80 && bitmap.height === 60, 'Synthetic lens output dimensions');
	const stats = luminanceStats(bitmap);
	check(
		stats.corners.every((value) => value > 120),
		`synthetic lens correction left dark corners: ${JSON.stringify(stats)}`
	);
	check(stats.center > 120, `synthetic lens center too dark: ${stats.center}`);
}

async function checkOptionalFormats(dirs: string[]) {
	let checked = 0;
	for (const entry of findFiles(dirs)) {
		const name = entry.name.toLowerCase();
		if (!/\.(heic|heif|tif|tiff)$/.test(name)) continue;
		const known = FORMAT_DIMENSIONS[name];
		const path = entry.path;
		if (known) {
			const decoded =
				known.format === 'heif'
					? await decodeHeif(toArrayBuffer(readFileSync(path)))
					: await decodeTiff(toArrayBuffer(readFileSync(path)));
			check(
				decoded.width === known.width && decoded.height === known.height,
				`${entry.name}: expected ${known.width}×${known.height}, got ${decoded.width}×${decoded.height}`
			);
			check(
				decoded.data.some((value) => value !== 0),
				`${entry.name}: decoded image is all zero`
			);
			pass(`${entry.name}: ${decoded.width}×${decoded.height} (${known.format})`);
			checked += 1;
			continue;
		}

		if (name.endsWith('.heic') || name.endsWith('.heif')) {
			const decoded = await decodeHeif(toArrayBuffer(readFileSync(path)));
			check(decoded.width > 0 && decoded.height > 0, `${entry.name}: empty HEIC dimensions`);
			pass(`${entry.name}: ${decoded.width}×${decoded.height} (heif)`);
			checked += 1;
		} else {
			const decoded = await decodeTiff(toArrayBuffer(readFileSync(path)));
			check(decoded.width > 0 && decoded.height > 0, `${entry.name}: empty TIFF dimensions`);
			pass(`${entry.name}: ${decoded.width}×${decoded.height} (tiff)`);
			checked += 1;
		}
	}
	if (checked === 0) skip('HEIC/TIFF samples (none found in sample directories)');
}

async function checkOptionalRaw(dirs: string[]) {
	const files = new Map(findFiles(dirs).map((entry) => [entry.name.toLowerCase(), entry.path]));
	const { decodeRaw } = (await import('../src/routes/tools/images/_lib/raw.js')) as { decodeRaw: DecodeRaw };

	for (const sample of RAW_SAMPLES) {
		const path = files.get(sample.file.toLowerCase());
		if (!path) {
			skip(`${sample.file} (not found)`);
			continue;
		}

		const bytes = readFileSync(path);
		const buffer = toArrayBuffer(bytes);
		const lens = readSonyLensCorrection(buffer);
		check(lens, `${sample.file}: lens tables were not found`);
		check(
			JSON.stringify(lens.distortion) === JSON.stringify(sample.lens.distortion),
			`${sample.file}: distortion table mismatch`
		);
		check(
			JSON.stringify(lens.shading) === JSON.stringify(sample.lens.shading),
			`${sample.file}: shading table mismatch`
		);
		check(JSON.stringify(lens.crop) === JSON.stringify(sample.lens.crop), `${sample.file}: crop mismatch`);
		const sha = createHash('sha256').update(bytes).digest('hex').slice(0, 12);

		for (const halfSize of [true, false]) {
			const label = `${sample.file} [${halfSize ? 'half' : 'full'}]`;
			const started = performance.now();
			const result = await decodeRaw(new File([bytes], sample.file), {
				halfSize,
				cameraWb: true
			});
			const expected = halfSize ? sample.half : sample.full;
			check(
				result.bitmap.width === expected.width && result.bitmap.height === expected.height,
				`${label}: expected ${expected.width}×${expected.height}, got ${result.bitmap.width}×${result.bitmap.height}`
			);
			check(result.meta.camera === sample.meta.camera, `${label}: camera ${result.meta.camera}`);
			check(result.meta.lens === sample.meta.lens, `${label}: lens ${result.meta.lens}`);
			check(result.meta.iso === sample.meta.iso, `${label}: ISO ${result.meta.iso}`);
			check(approxEqual(result.meta.aperture, sample.meta.aperture), `${label}: aperture ${result.meta.aperture}`);
			check(
				approxEqual(result.meta.focalLength, sample.meta.focalLength),
				`${label}: focal length ${result.meta.focalLength}`
			);
			check(approxEqual(result.meta.shutter, sample.meta.shutter, 1e-5), `${label}: shutter ${result.meta.shutter}`);

			const stats = luminanceStats(result.bitmap);
			check(
				stats.corners.every((value) => value >= sample.minCorner),
				`${label}: dark corner ${JSON.stringify(stats.corners)}`
			);
			const ms = Math.round(performance.now() - started);
			pass(
				`${label}: ${result.bitmap.width}×${result.bitmap.height}, ${result.meta.camera}, corners ${stats.corners.join('/')} (${ms} ms, sha ${sha})`
			);
		}
	}
}

function checkPixel(
	decoded: { width: number; data: Uint8ClampedArray },
	x: number,
	y: number,
	rgb: [number, number, number],
	alpha = 255,
	tolerance = 0
) {
	const offset = (y * decoded.width + x) * 4;
	const actual = [decoded.data[offset], decoded.data[offset + 1], decoded.data[offset + 2], decoded.data[offset + 3]];
	const expected = [...rgb, alpha];
	if (actual.some((value, index) => Math.abs(value - expected[index]) > tolerance)) {
		throw new Error(`pixel (${x},${y}) expected ${expected.join('/')}, got ${actual.join('/')}`);
	}
}

function createColorGrid(width: number, height: number) {
	const palette = [
		[255, 0, 0],
		[0, 255, 0],
		[0, 0, 255],
		[255, 255, 0],
		[0, 255, 255],
		[255, 0, 255]
	];
	const colors: number[][] = [];
	for (let index = 0; index < width * height; index += 1) colors.push(palette[index % palette.length]);
	return colors;
}

type TiffOptions = {
	width: number;
	height: number;
	channels: number;
	bits?: number;
	orientation?: number;
	compression?: number;
	extraSamples?: number;
	colors: number[][];
};

/** Minimal baseline TIFF encoder for small synthetic fixtures. */
function makeTiff(options: TiffOptions) {
	const { width, height, channels, bits = 8, orientation = 1, compression = 1, extraSamples, colors } = options;
	const bytesPerSample = bits / 8;
	const raw = Buffer.alloc(width * height * channels * bytesPerSample);
	for (let index = 0; index < width * height; index += 1) {
		const color = colors[index] ?? [];
		for (let channel = 0; channel < channels; channel += 1) {
			const offset = (index * channels + channel) * bytesPerSample;
			const value = color[channel] ?? 0;
			if (bits === 16) raw.writeUInt16LE(value, offset);
			else raw.writeUInt8(value, offset);
		}
	}
	const image = compression === 8 ? deflateSync(raw) : raw;

	const tags: Array<{ tag: number; type: number; count: number; value: number }> = [
		{ tag: 256, type: 4, count: 1, value: width },
		{ tag: 257, type: 4, count: 1, value: height },
		{ tag: 258, type: 3, count: channels, value: 0 },
		{ tag: 259, type: 3, count: 1, value: compression },
		{ tag: 262, type: 3, count: 1, value: 2 },
		{ tag: 273, type: 4, count: 1, value: 0 },
		{ tag: 274, type: 3, count: 1, value: orientation },
		{ tag: 277, type: 3, count: 1, value: channels },
		{ tag: 278, type: 4, count: 1, value: height },
		{ tag: 279, type: 4, count: 1, value: image.byteLength },
		{ tag: 284, type: 3, count: 1, value: 1 }
	];
	if (extraSamples !== undefined) {
		tags.push({ tag: 338, type: 3, count: 1, value: extraSamples });
	}
	tags.sort((a, b) => a.tag - b.tag);

	const ifdSize = 2 + tags.length * 12 + 4;
	let cursor = 8 + ifdSize;
	if (cursor % 2) cursor += 1;
	const bitsOffset = cursor;
	cursor += channels * 2;
	if (cursor % 2) cursor += 1;
	const dataOffset = cursor;

	const output = Buffer.alloc(dataOffset + image.byteLength);
	output.write('II', 0, 'ascii');
	output.writeUInt16LE(42, 2);
	output.writeUInt32LE(8, 4);
	output.writeUInt16LE(tags.length, 8);
	let entry = 10;
	for (const tag of tags) {
		output.writeUInt16LE(tag.tag, entry);
		output.writeUInt16LE(tag.type, entry + 2);
		output.writeUInt32LE(tag.count, entry + 4);
		let value = tag.value;
		if (tag.tag === 258) value = bitsOffset;
		else if (tag.tag === 273) value = dataOffset;
		if (tag.type === 3 && tag.count === 1) {
			output.writeUInt16LE(value, entry + 8);
			output.writeUInt16LE(0, entry + 10);
		} else {
			output.writeUInt32LE(value, entry + 8);
		}
		entry += 12;
	}
	output.writeUInt32LE(0, entry);
	for (let channel = 0; channel < channels; channel += 1) {
		output.writeUInt16LE(bits, bitsOffset + channel * 2);
	}
	image.copy(output, dataOffset);
	return output;
}

type SonyLensFixture = {
	shadingSetting: number;
	distortionSetting: number;
	shading: number[];
	distortion: number[];
	crop: { left: number; top: number; width: number; height: number };
};

/** Builds a tiny TIFF with the Sony MakerNote correction tags `readSonyLensCorrection` reads. */
function makeSonyLensTiff(fixture: SonyLensFixture) {
	type Entry = { tag: number; type: number; count: number; values: number[] };
	const entries: Entry[] = [
		{ tag: 0xc61f, type: 4, count: 2, values: [fixture.crop.left, fixture.crop.top] },
		{ tag: 0xc620, type: 4, count: 2, values: [fixture.crop.width, fixture.crop.height] },
		{ tag: 0x7031, type: 3, count: 1, values: [fixture.shadingSetting] },
		{ tag: 0x7036, type: 3, count: 1, values: [fixture.distortionSetting] }
	];
	if (fixture.shading.length > 0) {
		entries.push({
			tag: 0x7032,
			type: 3,
			count: fixture.shading.length + 1,
			values: [fixture.shading.length, ...fixture.shading]
		});
	}
	if (fixture.distortion.length > 0) {
		entries.push({
			tag: 0x7037,
			type: 3,
			count: fixture.distortion.length + 1,
			values: [fixture.distortion.length, ...fixture.distortion]
		});
	}
	entries.sort((a, b) => a.tag - b.tag);

	const ifdSize = 2 + entries.length * 12 + 4;
	let cursor = 8 + ifdSize;
	if (cursor % 2) cursor += 1;
	const offsets = new Map<number, number>();
	for (const entry of entries) {
		if (entry.type === 3 ? entry.count > 2 : entry.count > 1) {
			offsets.set(entry.tag, cursor);
			cursor += entry.count * (entry.type === 3 ? 2 : 4);
			if (cursor % 2) cursor += 1;
		}
	}
	const output = Buffer.alloc(cursor);
	output.write('II', 0, 'ascii');
	output.writeUInt16LE(42, 2);
	output.writeUInt32LE(8, 4);
	output.writeUInt16LE(entries.length, 8);
	let index = 10;
	for (const entry of entries) {
		output.writeUInt16LE(entry.tag, index);
		output.writeUInt16LE(entry.type, index + 2);
		output.writeUInt32LE(entry.count, index + 4);
		const valueOffset = offsets.get(entry.tag);
		if (valueOffset !== undefined) {
			output.writeUInt32LE(valueOffset, index + 8);
			entry.values.forEach((value, item) => {
				if (entry.type === 3) output.writeUInt16LE(value & 0xffff, valueOffset + item * 2);
				else output.writeUInt32LE(value, valueOffset + item * 4);
			});
		} else {
			entry.values.forEach((value, item) => {
				if (entry.type === 3) output.writeUInt16LE(value & 0xffff, index + 8 + item * 2);
				else output.writeUInt32LE(value, index + 8 + item * 4);
			});
		}
		index += 12;
	}
	output.writeUInt32LE(0, index);
	return toArrayBuffer(output);
}

function findFiles(dirs: string[]) {
	const files: Array<{ name: string; path: string }> = [];
	const seen = new Set<string>();
	const visit = (dir: string, depth: number) => {
		if (!existsSync(dir) || depth > 4) return;
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const path = resolve(dir, entry.name);
			if (entry.isDirectory()) visit(path, depth + 1);
			else if (entry.isFile() && statSync(path).isFile() && !seen.has(path)) {
				seen.add(path);
				files.push({ name: entry.name, path });
			}
		}
	};
	for (const dir of dirs) visit(resolve(dir), 0);
	return files;
}

function luminanceStats(bitmap: { width: number; height: number; pixels: Uint8ClampedArray }) {
	const { width, height, pixels } = bitmap;
	const mean = (left: number, top: number, tileWidth: number, tileHeight: number) => {
		let sum = 0;
		let count = 0;
		for (let y = top; y < Math.min(height, top + tileHeight); y += 1) {
			for (let x = left; x < Math.min(width, left + tileWidth); x += 1) {
				const offset = (y * width + x) * 4;
				sum += (pixels[offset] + pixels[offset + 1] + pixels[offset + 2]) / 3;
				count += 1;
			}
		}
		return Math.round(sum / Math.max(1, count));
	};
	const size = Math.max(2, Math.round(Math.min(width, height) * 0.02));
	return {
		corners: [
			mean(0, 0, size, size),
			mean(width - size, 0, size, size),
			mean(0, height - size, size, size),
			mean(width - size, height - size, size, size)
		],
		center: mean(Math.round(width / 2 - size / 2), Math.round(height / 2 - size / 2), size, size)
	};
}

function toArrayBuffer(bytes: Buffer) {
	return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

let failures = 0;
function pass(message: string) {
	console.log(`  ok  ${message}`);
}
function skip(message: string) {
	console.log(`  skip  ${message}`);
}
function recordFailure(label: string, error: unknown) {
	failures += 1;
	console.error(`  FAIL  ${label}: ${error instanceof Error ? error.message : String(error)}`);
}

async function main() {
	const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
	const envDirs = (process.env.IMAGE_SAMPLES_DIR ?? '')
		.split(':')
		.map((entry) => entry.trim())
		.filter(Boolean);
	const defaultDir = fileURLToPath(new URL('../tests/image-samples', import.meta.url));
	const requested = args.length > 0 ? args : envDirs.length > 0 ? envDirs : [defaultDir];
	const dirs = [...new Set([...requested, ...envDirs].map((dir) => resolve(dir)))].filter((dir) => existsSync(dir));

	installCanvasShim();
	const shimDir = installRawWorker();
	const tempDir = mkdtempSync(join(tmpdir(), 'image-sample-fixtures-'));

	console.log('Synthetic format fixtures');
	try {
		await checkSyntheticTiff(tempDir);
		pass('TIFF orientation, alpha, deflate, 16-bit');
	} catch (error) {
		recordFailure('TIFF synthetic', error);
	}

	console.log('Synthetic Sony ARW lens correction');
	try {
		await checkSyntheticSony();
		pass('Sony tables, crop and bright corners');
	} catch (error) {
		recordFailure('Sony synthetic', error);
	}

	console.log('Optional format samples');
	try {
		await checkOptionalFormats(dirs);
	} catch (error) {
		recordFailure('format samples', error);
	}

	console.log('Optional camera RAW samples');
	try {
		await checkOptionalRaw(dirs);
	} catch (error) {
		recordFailure('RAW samples', error);
	}

	rmSync(tempDir, { recursive: true, force: true });
	rmSync(shimDir, { recursive: true, force: true });

	if (failures > 0) {
		console.error(`\n${failures} image sample check(s) failed.`);
		process.exit(1);
	}
	console.log('\nAll image sample checks passed.');
}

await main();
