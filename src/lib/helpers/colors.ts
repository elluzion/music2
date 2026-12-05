/**
 * Return the dominant color of an image using k-means clustering.
 * @param img Source image element
 * @param k Number of colors to cluster (default is 5)
 * @returns A hex color string representing the dominant color.
 */
export async function dominantColor(img: HTMLImageElement | HTMLCanvasElement, k = 5): Promise<string> {
	const canvas = img instanceof HTMLCanvasElement ? img : await getCanvasOfImage(img, 96);
	const data = canvas
		.getContext('2d', { willReadFrequently: true })!
		.getImageData(0, 0, canvas.width, canvas.height).data;

	const pixels: number[][] = [];
	for (let i = 0; i < data.length; i += 4) {
		if (data[i + 3] > 127) pixels.push([data[i], data[i + 1], data[i + 2]]);
	}

	return kmeans(pixels, k)[0];
}

/**
 * Take an image and return the k most dominant colors in each quadrant.
 * @param img Source image element
 * @param k Number of colors to return per quadrant
 * @returns An array of 4 arrays, each containing k hex color strings for the corresponding quadrant.
 */
export async function quadrantColors(img: HTMLImageElement | HTMLCanvasElement, k = 4) {
	const canvas = img instanceof HTMLCanvasElement ? img : await getCanvasOfImage(img, 64);
	const ctx = canvas.getContext('2d', { willReadFrequently: true });
	if (!ctx) throw new Error('Failed to get canvas context');

	const result = [];
	const width = canvas.width;
	const height = canvas.height;
	const sourceWidth = img instanceof HTMLCanvasElement ? img.width : img.naturalWidth;
	const sourceHeight = img instanceof HTMLCanvasElement ? img.height : img.naturalHeight;
	for (const [qx, qy] of [
		[0, 0], // top-left
		[1, 0], // top-right
		[0, 1], // bottom-left
		[1, 1] // bottom-right
	]) {
		ctx.clearRect(0, 0, width, height);
		ctx.drawImage(
			img,
			(qx * sourceWidth) / 2,
			(qy * sourceHeight) / 2,
			sourceWidth / 2,
			sourceHeight / 2,
			0,
			0,
			width,
			height
		);
		const data = ctx.getImageData(0, 0, width, height).data;

		const pixels = [];
		for (let i = 0; i < data.length; i += 4) {
			if (data[i + 3] > 127) pixels.push([data[i], data[i + 1], data[i + 2]]);
		}
		result.push(pixels.length ? kmeans(pixels, k) : []);
	}
	return result;
}

const rgbToHex = ([r, g, b]: [number, number, number]) =>
	'#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');

/**
 * Get a canvas element containing the image, scaled to fit within a square of size S.
 * @param img The source image element.
 * @param size The maximum size of the canvas (default is 64).
 * @returns A promise that resolves to the canvas element containing the scaled image.
 */
async function getCanvasOfImage(img: HTMLImageElement, size = 64) {
	await img.decode();
	const canvas = document.createElement('canvas');
	const ratio = Math.min(size / img.naturalWidth, size / img.naturalHeight);
	canvas.width = Math.round(img.naturalWidth * ratio);
	canvas.height = Math.round(img.naturalHeight * ratio);
	const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
	ctx.drawImage(img, 0, 0, img.naturalWidth, img.naturalHeight, 0, 0, canvas.width, canvas.height);
	return canvas;
}

/**
 * Perform k-means clustering on an array of RGB pixel values to find the dominant colors.
 * @param pixels An array of RGB pixel values, where each pixel is represented as an array of three numbers [R, G, B].
 * @param k The number of dominant colors to find.
 * @param iterations The number of iterations to run the k-means algorithm.
 * @returns An array of the dominant colors in hex format.
 */
function kmeans(pixels: number[][], k: number, iterations = 12) {
	const centers = Array.from({ length: k }, (_, i) => [...pixels[Math.floor(((i + 0.5) * pixels.length) / k)]]);
	const counts = new Array(k).fill(0);

	for (let it = 0; it < iterations; it++) {
		const sums = Array.from({ length: k }, () => [0, 0, 0]);
		counts.fill(0);

		for (const p of pixels) {
			let best = 0,
				bestD = Infinity;
			for (let c = 0; c < k; c++) {
				const d = (p[0] - centers[c][0]) ** 2 + (p[1] - centers[c][1]) ** 2 + (p[2] - centers[c][2]) ** 2;
				if (d < bestD) {
					bestD = d;
					best = c;
				}
			}
			counts[best]++;
			sums[best][0] += p[0];
			sums[best][1] += p[1];
			sums[best][2] += p[2];
		}

		for (let c = 0; c < k; c++) {
			if (counts[c]) centers[c] = sums[c].map((s) => Math.round(s / counts[c]));
		}
	}

	return centers
		.map((color, i) => ({ color, count: counts[i] }))
		.sort((a, b) => b.count - a.count)
		.map((x) => rgbToHex(x.color as [number, number, number]));
}

/**
 * Derive a stable hue (0-359) from a label, so the same name keeps its colour everywhere.
 * @param value Any string, such as a tag name.
 * @returns A hue in degrees.
 */
export function hueFromString(value: string): number {
	let hash = 0;
	for (let i = 0; i < value.length; i++) {
		hash ^= value.charCodeAt(i);
		hash = hash * 160000000;
	}
	return (hash >>> 0) % 360;
}

/**
 * Convert a hex color string to its corresponding hue value in degrees (0-360).
 * @param hex A hex color string (e.g., "#RRGGBB" or "#RGB").
 * @returns The hue value in degrees (0-360).
 */
export function hexToHue(hex: string): number {
	const h = hex.replace('#', '');
	const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;

	const r = parseInt(full.slice(0, 2), 16) / 255;
	const g = parseInt(full.slice(2, 4), 16) / 255;
	const b = parseInt(full.slice(4, 6), 16) / 255;

	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const d = max - min;

	if (d === 0) return 0;

	let hue: number;
	if (max === r) hue = ((g - b) / d) % 6;
	else if (max === g) hue = (b - r) / d + 2;
	else hue = (r - g) / d + 4;

	hue *= 60;
	return hue < 0 ? hue + 360 : hue;
}
