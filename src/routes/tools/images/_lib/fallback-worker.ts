import type { DecodedPixels } from './decoder-core.js';
import type { FallbackDecodeRequest, FallbackDecodeResponse } from './types.js';

type WorkerScope = {
	onmessage: ((event: MessageEvent<FallbackDecodeRequest>) => void) | null;
	postMessage: (message: FallbackDecodeResponse, transfer?: Transferable[]) => void;
};

/** Wires a format-specific worker entry to a single decoder function. */
export function startFallbackWorker(decode: (buffer: ArrayBuffer) => Promise<DecodedPixels>) {
	const scope = self as unknown as WorkerScope;

	scope.onmessage = (event) => {
		void handle(event.data);
	};

	async function handle(request: FallbackDecodeRequest) {
		try {
			const bitmap = paint(await decode(request.buffer));
			scope.postMessage({ id: request.id, bitmap, width: bitmap.width, height: bitmap.height }, [bitmap]);
		} catch (error) {
			scope.postMessage({
				id: request.id,
				error: error instanceof Error ? error.message : String(error)
			});
		}
	}
}

function paint({ width, height, data, orientation }: DecodedPixels) {
	const source = new OffscreenCanvas(width, height);
	const sourceContext = source.getContext('2d');
	if (!sourceContext) throw new Error('Canvas is unavailable.');

	sourceContext.putImageData(new ImageData(data as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
	if (orientation === 1) return source.transferToImageBitmap();

	// EXIF orientations 5–8 rotate the frame, so the output canvas swaps edges.
	const swapped = orientation >= 5;
	const canvas = new OffscreenCanvas(swapped ? height : width, swapped ? width : height);
	const context = canvas.getContext('2d');
	if (!context) throw new Error('Canvas is unavailable.');

	context.setTransform(...orientationTransform(orientation, width, height));
	context.drawImage(source, 0, 0);
	return canvas.transferToImageBitmap();
}

/** Canvas transform for EXIF orientation values 2–8; 1 is handled directly. */
function orientationTransform(
	orientation: number,
	width: number,
	height: number
): [number, number, number, number, number, number] {
	switch (orientation) {
		case 2:
			return [-1, 0, 0, 1, width, 0];
		case 3:
			return [-1, 0, 0, -1, width, height];
		case 4:
			return [1, 0, 0, -1, 0, height];
		case 5:
			return [0, 1, 1, 0, 0, 0];
		case 6:
			return [0, 1, -1, 0, height, 0];
		case 7:
			return [0, -1, -1, 0, height, width];
		case 8:
			return [0, -1, 1, 0, 0, width];
		default:
			return [1, 0, 0, 1, 0, 0];
	}
}
