import type { EncodeRequest, EncodeResponse, EncodeResult } from './types.js';

type Pending = {
	resolve: (result: EncodeResult) => void;
	reject: (error: Error) => void;
};

/**
 * A single encoder worker handles every output format. Reusing it keeps the
 * AVIF wasm module warm between images and keeps encoding off the main thread.
 */
export class ImageEncoder {
	private worker: Worker | undefined;
	private pending = new Map<number, Pending>();
	private nextId = 0;

	encode(request: Omit<EncodeRequest, 'id'>): Promise<EncodeResult> {
		const worker = this.ensureWorker();
		const id = this.nextId++;

		return new Promise<EncodeResult>((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			worker.postMessage({ ...request, id }, [request.bitmap]);
		});
	}

	private ensureWorker() {
		if (this.worker) return this.worker;

		const worker = new Worker(new URL('./encoder.worker.ts', import.meta.url), { type: 'module' });

		worker.onmessage = (event: MessageEvent<EncodeResponse>) => {
			const pending = this.pending.get(event.data.id);
			if (!pending) return;

			this.pending.delete(event.data.id);

			if ('error' in event.data) pending.reject(new Error(event.data.error));
			else {
				const { id: _id, ...result } = event.data;
				pending.resolve(result);
			}
		};

		worker.onerror = (event) => {
			const error = new Error(event.message || 'The image encoder stopped unexpectedly.');
			for (const pending of this.pending.values()) pending.reject(error);
			this.pending.clear();
			this.worker?.terminate();
			this.worker = undefined;
		};

		this.worker = worker;
		return worker;
	}

	dispose() {
		this.worker?.terminate();
		this.worker = undefined;

		for (const pending of this.pending.values()) pending.reject(new Error('The image encoder was closed.'));
		this.pending.clear();
	}
}
