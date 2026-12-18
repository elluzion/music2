/**
 * Sony ARWs carry the lens corrections the camera applied to its own JPEG in
 * the raw image IFD: vignetting (shading) and distortion, each as a setting
 * plus a radial sample table. Reading and applying them here lets a RAW
 * conversion match the camera framing instead of showing the lens' black
 * corners, which wide-angle kit lenses leave at the sensor edge.
 */

export type SonyLensCorrection = {
	/** Radial distortion samples in 1/16384 units, or null when off/absent. */
	distortion: number[] | null;
	/** Radial vignetting samples in 1/16384 units, or null when off/absent. */
	shading: number[] | null;
	/** DNG default crop in full-size raw pixels, when the file records one. */
	crop: { left: number; top: number; width: number; height: number } | null;
};

export type RawPixels = {
	width: number;
	height: number;
	colors: number;
	data: Uint8Array | Uint16Array;
};

export type CropRect = {
	left: number;
	top: number;
	width: number;
	height: number;
};

const TYPE_SIZE: Record<number, number> = {
	1: 1,
	2: 1,
	3: 2,
	4: 4,
	5: 8,
	6: 1,
	7: 1,
	8: 2,
	9: 4,
	10: 8,
	11: 4,
	12: 8,
	13: 4
};

const TAG_SHADING_SETTING = 0x7031;
const TAG_SHADING_TABLE = 0x7032;
const TAG_DISTORTION_SETTING = 0x7036;
const TAG_DISTORTION_TABLE = 0x7037;
const TAG_CROP_ORIGIN = 0xc61f;
const TAG_CROP_SIZE = 0xc620;
const TAG_SUB_IFDS = 0x014a;
const TAG_EXIF_IFD = 0x8769;
const INTERESTING = new Set([
	TAG_SHADING_SETTING,
	TAG_SHADING_TABLE,
	TAG_DISTORTION_SETTING,
	TAG_DISTORTION_TABLE,
	TAG_CROP_ORIGIN,
	TAG_CROP_SIZE
]);

/** ExifTool settings: 256/0 Off, 257/272 and 1/17 Auto, 255/511 unavailable. */
const SHADING_ACTIVE = new Set([257, 272]);
const DISTORTION_ACTIVE = new Set([1, 17]);
const SAMPLE_SCALE = 16384;

export function readSonyLensCorrection(buffer: ArrayBuffer): SonyLensCorrection | null {
	if (buffer.byteLength < 8) return null;

	const view = new DataView(buffer);
	const head = String.fromCharCode(view.getUint8(0), view.getUint8(1));
	if (head !== 'II' && head !== 'MM') return null;

	const little = head === 'II';
	// Classic TIFF only; ARWs are not BigTIFF.
	if (view.getUint16(2, little) !== 42) return null;
	if (view.getUint32(4, little) < 8) return null;

	const u16 = (offset: number) => view.getUint16(offset, little);
	const u32 = (offset: number) => view.getUint32(offset, little);
	const i16 = (offset: number) => view.getInt16(offset, little);

	const found = new Map<number, number[]>();
	const queue = [u32(4)];
	const visited = new Set<number>();

	for (let dirs = 0; queue.length > 0 && dirs < 32; dirs += 1) {
		const offset = queue.shift()!;
		if (visited.has(offset) || offset < 8 || offset + 2 > buffer.byteLength) continue;
		visited.add(offset);

		const entries = u16(offset);
		if (entries === 0 || entries > 8192) continue;

		const entriesEnd = offset + 2 + entries * 12;
		if (entriesEnd + 4 > buffer.byteLength) continue;

		for (let index = 0; index < entries; index += 1) {
			const entry = offset + 2 + index * 12;
			const tag = u16(entry);
			const type = u16(entry + 2);
			const count = u32(entry + 4);
			const size = TYPE_SIZE[type];
			if (!size) continue;

			const total = size * count;
			if (count === 0 || total > buffer.byteLength) continue;

			const valueOffset = total <= 4 ? entry + 8 : u32(entry + 8);
			if (valueOffset < 8 || valueOffset + total > buffer.byteLength) continue;

			if (INTERESTING.has(tag) && !found.has(tag) && count <= 64) {
				const values: number[] = [];
				const raw: number[] = [];
				for (let i = 0; i < count; i += 1) {
					const at = valueOffset + i * size;
					if (type === 3) {
						const value = u16(at);
						raw.push(value);
						values.push(value > 0x7fff ? value - 0x10000 : value);
					} else if (type === 4) {
						const value = u32(at);
						raw.push(value);
						values.push(value);
					} else if (type === 8) {
						const value = i16(at);
						raw.push(value);
						values.push(value);
					}
				}
				const isTable = tag === TAG_SHADING_TABLE || tag === TAG_DISTORTION_TABLE;
				found.set(tag, isTable ? values : raw);
			}

			if (tag === TAG_EXIF_IFD && (type === 4 || type === 13) && count === 1) {
				queue.push(u32(valueOffset));
			} else if (tag === TAG_SUB_IFDS && (type === 4 || type === 13) && count <= 16) {
				for (let i = 0; i < count; i += 1) queue.push(u32(valueOffset + i * 4));
			}
		}

		const next = u32(entriesEnd);
		if (next >= 8) queue.push(next);
	}

	const setting = (tag: number) => found.get(tag)?.[0];
	const table = (tag: number) => {
		const values = found.get(tag);
		if (!values || values.length < 3) return null;

		// First value is the sample count: 16 for newer bodies, 11 samples
		// padded into the same 17-value buffer for many APS-C bodies.
		const samples = values[0];
		if (!Number.isInteger(samples) || samples < 2 || samples > 32 || values.length < samples + 1) {
			return null;
		}

		const result = values.slice(1, samples + 1);
		if (result.every((value) => value === 0)) return null;
		return result;
	};

	const shadingSetting = setting(TAG_SHADING_SETTING);
	const shading = shadingSetting !== undefined && SHADING_ACTIVE.has(shadingSetting) ? table(TAG_SHADING_TABLE) : null;

	const distortionSetting = setting(TAG_DISTORTION_SETTING);
	const distortion =
		distortionSetting !== undefined && DISTORTION_ACTIVE.has(distortionSetting) ? table(TAG_DISTORTION_TABLE) : null;

	if (!shading && !distortion) return null;

	const origin = found.get(TAG_CROP_ORIGIN);
	const size = found.get(TAG_CROP_SIZE);
	let crop: SonyLensCorrection['crop'] = null;
	if (origin && size && origin.length >= 2 && size.length >= 2 && size[0] > 0 && size[1] > 0) {
		crop = { left: origin[0], top: origin[1], width: size[0], height: size[1] };
	}

	return { distortion, shading, crop };
}

function evaluateTable(table: number[], radius: number): number {
	const last = table.length - 1;
	if (last <= 0) return table[0] ?? 0;

	const position = Math.min(1, Math.max(0, radius)) * last;
	const index = Math.min(last - 1, Math.floor(position));
	const fraction = position - index;
	return table[index] + (table[index + 1] - table[index]) * fraction;
}

/** Largest radial magnification on the output border; barrel needs a fill zoom. */
function maxRadialFactor(table: number[], minRadius: number): number {
	const factor = (radius: number) => 1 + evaluateTable(table, radius) / SAMPLE_SCALE;
	const last = table.length - 1;
	let max = Math.max(factor(minRadius), factor(1));

	for (let i = 1; i < last; i += 1) {
		const radius = i / last;
		if (radius > minRadius && radius < 1) max = Math.max(max, factor(radius));
	}

	return max;
}

let linearLut: Float32Array | null = null;
let srgbLut: Uint8Array | null = null;

function getShadingLuts() {
	if (!linearLut) {
		linearLut = new Float32Array(256);
		for (let i = 0; i < 256; i += 1) {
			const value = i / 255;
			linearLut[i] = value <= 0.04045 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
		}
	}

	if (!srgbLut) {
		srgbLut = new Uint8Array(65536);
		for (let i = 0; i < 65536; i += 1) {
			const value = i / 65535;
			const encoded = value <= 0.0031308 ? value * 12.92 : 1.055 * Math.pow(value, 1 / 2.4) - 0.055;
			srgbLut[i] = Math.min(255, Math.max(0, Math.round(encoded * 255)));
		}
	}

	return { linearLut, srgbLut };
}

function applyGain(value: number, gain: number): number {
	const clamped = value <= 0 ? 0 : value >= 255 ? 255 : value;
	const low = clamped | 0;
	const high = low < 255 ? low + 1 : 255;
	const fraction = clamped - low;
	const linearValue = linearLut![low] * (1 - fraction) + linearLut![high] * fraction;
	const scaled = linearValue * gain;
	if (scaled <= 0) return 0;
	if (scaled >= 1) return 255;
	return srgbLut![(scaled * 65535) | 0];
}

function clampByte(value: number): number {
	return value <= 0 ? 0 : value >= 255 ? 255 : (value + 0.5) | 0;
}

/**
 * Crops and resamples the decoded RAW into a bitmap with the camera's
 * embedded distortion and shading corrections applied. Coordinates are image
 * pixels (already scaled for LibRaw's half-size mode).
 */
export async function renderCorrectedBitmap(
	image: RawPixels,
	correction: SonyLensCorrection,
	crop: CropRect,
	bandPixels: number
): Promise<ImageBitmap> {
	const { width: srcWidth, height: srcHeight, colors, data } = image;
	const outWidth = crop.width;
	const outHeight = crop.height;
	const centerX = crop.left + outWidth / 2;
	const centerY = crop.top + outHeight / 2;
	const halfDiagonal = Math.hypot(outWidth, outHeight) / 2;
	const minRadius = Math.min(outWidth, outHeight) / (2 * halfDiagonal);

	const distortion = correction.distortion;
	const shading = correction.shading;
	let zoom = 1;
	if (distortion && distortion.length >= 2) {
		const maxFactor = maxRadialFactor(distortion, minRadius);
		if (maxFactor > 0) zoom = 1 / maxFactor;
	}

	const canvas = new OffscreenCanvas(outWidth, outHeight);
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Canvas is unavailable.');

	if (shading) getShadingLuts();

	// Radial scale and shading gain only depend on the squared distance from
	// the centre, so precompute both for every pixel bucket once.
	const LUT_SIZE = 8192;
	const LUT_MAX = LUT_SIZE - 1;
	const scaleLut = new Float32Array(LUT_SIZE);
	const gainLut = shading ? new Float32Array(LUT_SIZE) : null;
	for (let i = 0; i < LUT_SIZE; i += 1) {
		const radius = Math.sqrt(i / LUT_MAX);
		scaleLut[i] = distortion ? zoom * (1 + evaluateTable(distortion, radius) / SAMPLE_SCALE) : zoom;
		if (gainLut && shading) {
			gainLut[i] = Math.min(4, Math.max(0, 1 + evaluateTable(shading, radius) / SAMPLE_SCALE));
		}
	}

	const invRadiusSq = 1 / (halfDiagonal * halfDiagonal);
	const dxStart = 0.5 - outWidth / 2;
	const rowStride = srcWidth * colors;

	let pixels: Uint8Array;
	if (data instanceof Uint8Array) {
		pixels = data;
	} else {
		pixels = new Uint8Array(data.length);
		for (let i = 0; i < data.length; i += 1) pixels[i] = data[i] >> 8;
	}

	const hasColor = colors >= 3;
	const bandHeight = Math.max(1, Math.min(outHeight, Math.floor(bandPixels / outWidth)));

	for (let top = 0; top < outHeight; top += bandHeight) {
		const rows = Math.min(bandHeight, outHeight - top);
		const rgba = new Uint8ClampedArray(rows * outWidth * 4);
		let target = 0;

		for (let localY = 0; localY < rows; localY += 1) {
			const dy = top + localY + 0.5 - outHeight / 2;
			const dy2 = dy * dy;

			for (let x = 0; x < outWidth; x += 1) {
				const dx = dxStart + x;
				const radiusSq = (dx * dx + dy2) * invRadiusSq;
				let bucket = (radiusSq * LUT_MAX) | 0;
				if (bucket < 0) bucket = 0;
				else if (bucket > LUT_MAX) bucket = LUT_MAX;

				const scale = scaleLut[bucket];
				let fx = centerX + dx * scale - 0.5;
				let fy = centerY + dy * scale - 0.5;
				if (fx < 0) fx = 0;
				else if (fx > srcWidth - 1) fx = srcWidth - 1;
				if (fy < 0) fy = 0;
				else if (fy > srcHeight - 1) fy = srcHeight - 1;

				const x0 = fx | 0;
				const y0 = fy | 0;
				const x1 = x0 < srcWidth - 1 ? x0 + 1 : x0;
				const y1 = y0 < srcHeight - 1 ? y0 + 1 : y0;
				const tx = fx - x0;
				const ty = fy - y0;
				const w00 = (1 - tx) * (1 - ty);
				const w10 = tx * (1 - ty);
				const w01 = (1 - tx) * ty;
				const w11 = tx * ty;

				const row0 = y0 * rowStride;
				const row1 = y1 * rowStride;
				const col0 = x0 * colors;
				const col1 = x1 * colors;
				const base00 = row0 + col0;
				const base10 = row0 + col1;
				const base01 = row1 + col0;
				const base11 = row1 + col1;

				const gain = gainLut ? gainLut[bucket] : 1;

				if (hasColor) {
					let r = pixels[base00] * w00 + pixels[base10] * w10 + pixels[base01] * w01 + pixels[base11] * w11;
					let g =
						pixels[base00 + 1] * w00 + pixels[base10 + 1] * w10 + pixels[base01 + 1] * w01 + pixels[base11 + 1] * w11;
					let b =
						pixels[base00 + 2] * w00 + pixels[base10 + 2] * w10 + pixels[base01 + 2] * w01 + pixels[base11 + 2] * w11;

					if (gain !== 1) {
						r = applyGain(r, gain);
						g = applyGain(g, gain);
						b = applyGain(b, gain);
					} else {
						r = clampByte(r);
						g = clampByte(g);
						b = clampByte(b);
					}

					rgba[target++] = r;
					rgba[target++] = g;
					rgba[target++] = b;
					rgba[target++] = 255;
				} else {
					let value = pixels[base00] * w00 + pixels[base10] * w10 + pixels[base01] * w01 + pixels[base11] * w11;
					value = gain !== 1 ? applyGain(value, gain) : clampByte(value);
					rgba[target++] = value;
					rgba[target++] = value;
					rgba[target++] = value;
					rgba[target++] = 255;
				}
			}
		}

		context.putImageData(new ImageData(rgba, outWidth, rows), 0, top);
	}

	return canvas.transferToImageBitmap();
}
