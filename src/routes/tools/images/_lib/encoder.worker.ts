import type { EncodeRequest, EncodeResponse } from './types.js';

type WorkerScope = {
	onmessage: ((event: MessageEvent<EncodeRequest>) => void) | null;
	postMessage: (message: EncodeResponse, transfer?: Transferable[]) => void;
};

const scope = self as unknown as WorkerScope;

scope.onmessage = (event) => {
	void handle(event.data);
};

async function handle(request: EncodeRequest) {
	try {
		const result = await encode(request);
		scope.postMessage({ id: request.id, ...result });
	} catch (error) {
		scope.postMessage({
			id: request.id,
			error: error instanceof Error ? error.message : String(error)
		});
	}
}

async function encode(request: EncodeRequest) {
	const { bitmap, format, width, height, quality, targetBytes, matte } = request;
	const canvas = new OffscreenCanvas(width, height);
	const context = canvas.getContext('2d', { alpha: format !== 'jpeg', willReadFrequently: format === 'avif' });

	if (!context) throw new Error('Canvas is unavailable.');

	context.imageSmoothingEnabled = true;
	context.imageSmoothingQuality = 'high';

	if (format === 'jpeg') {
		context.fillStyle = matte;
		context.fillRect(0, 0, width, height);
	}

	context.drawImage(bitmap, 0, 0, width, height);
	bitmap.close();

	const lossy = format !== 'png';

	if (targetBytes && lossy) {
		const result = await encodeToTarget(canvas, context, format, targetBytes, quality);
		return { ...result, width, height };
	}

	const blob = await encodeAt(canvas, context, format, quality);
	return {
		blob,
		width,
		height,
		quality,
		// PNG cannot trade quality for size, so a target is only reported when missed.
		targetMissed: targetBytes && !lossy ? blob.size > targetBytes : undefined
	};
}

async function encodeToTarget(
	canvas: OffscreenCanvas,
	context: OffscreenCanvasRenderingContext2D,
	format: EncodeRequest['format'],
	targetBytes: number,
	startQuality: number
) {
	let low = 1;
	let high = 100;
	let best: { blob: Blob; quality: number } | undefined;

	const firstQuality = Math.min(90, Math.max(10, startQuality || 82));
	const first = await encodeAt(canvas, context, format, firstQuality);

	if (first.size <= targetBytes) {
		best = { blob: first, quality: firstQuality };
		low = firstQuality + 1;
	} else {
		high = firstQuality - 1;
	}

	// A few probes land close to the limit; AVIF gets fewer because each encode is expensive.
	const probes = format === 'avif' ? 3 : 6;

	for (let attempt = 0; attempt < probes && low <= high; attempt += 1) {
		const quality = Math.floor((low + high) / 2);
		const blob = await encodeAt(canvas, context, format, quality);

		if (blob.size <= targetBytes) {
			best = { blob, quality };
			low = quality + 1;
		} else {
			high = quality - 1;
		}
	}

	if (!best) {
		const smallest = await encodeAt(canvas, context, format, 1);
		return {
			blob: smallest,
			quality: 1,
			targetMissed: smallest.size > targetBytes
		};
	}

	return best;
}

async function encodeAt(
	canvas: OffscreenCanvas,
	context: OffscreenCanvasRenderingContext2D,
	format: EncodeRequest['format'],
	quality: number
) {
	if (format === 'avif') {
		const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
		const { default: encodeAvif } = await import('@jsquash/avif/encode');
		const buffer = await encodeAvif(imageData, { quality, speed: 7 });
		return new Blob([buffer], { type: 'image/avif' });
	}

	const type = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
	const blob = await canvas.convertToBlob({
		type,
		quality: format === 'png' ? undefined : quality / 100
	});

	if (blob.type !== type) {
		throw new Error(`${type} export is not supported by this browser.`);
	}

	return blob;
}
