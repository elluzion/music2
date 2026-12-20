import { untrack } from 'svelte';
import { BitmapCache } from './bitmap-cache.js';
import { isHandheld } from './capabilities.js';
import { FallbackDecoder } from './fallback-decoder.js';
import { buildPreviews, computeOutputSize, decodeStandard, detectAlpha } from './decode.js';
import { ImageEncoder } from './encoder-client.js';
import { friendlyError } from './errors.js';
import {
	createJobId,
	extensionOf,
	isRawFile,
	resolveOutputFormat,
	sourceFormatLabel
} from './formats.js';
import { decodeRaw } from './raw.js';
import type { ImageJob, Settings, SourceMeta } from './types.js';

const CACHE_BUDGET = isHandheld ? 96 * 1024 * 1024 : 320 * 1024 * 1024;
const OUTPUT_BUDGET = isHandheld ? 64 * 1024 * 1024 : 256 * 1024 * 1024;

interface ImageProcessorDeps {
	settings: () => Settings;
}

export class ImageProcessor {
	jobs = $state<ImageJob[]>([]);
	activeId = $state<string>();
	processing = $state(false);

	private queue: string[] = [];
	private draining = false;
	private generation = 0;
	private reprocessTimer: ReturnType<typeof setTimeout> | undefined;
	private encoder: ImageEncoder | undefined;
	private fallbackDecoder: FallbackDecoder | undefined;
	private decodedCache = new BitmapCache(CACHE_BUDGET);
	private waiters = new Map<string, Array<(blob: Blob | undefined) => void>>();
	private readonly settings: () => Settings;

	constructor(deps: ImageProcessorDeps) {
		this.settings = deps.settings;
	}

	get activeJob() {
		return this.jobs.find((job) => job.id === this.activeId) ?? this.jobs[0];
	}

	get hasRaw() {
		return this.jobs.some((job) => job.isRaw);
	}

	get readyJobs() {
		return this.jobs.filter((job) => job.outputFormat && (job.status === 'done' || job.status === 'stale'));
	}

	get readyCount() {
		return this.readyJobs.length;
	}

	get doneCount() {
		return this.jobs.filter((job) => job.status === 'done').length;
	}

	get queuedCount() {
		return this.jobs.filter((job) => job.status === 'queued').length;
	}

	addJobs(accepted: File[]) {
		const added: ImageJob[] = accepted.map((file) => ({
			id: createJobId(),
			file,
			name: file.name,
			size: file.size,
			extension: extensionOf(file.name),
			sourceFormat: sourceFormatLabel(file),
			isRaw: isRawFile(file),
			status: 'queued'
		}));

		this.jobs = [...this.jobs, ...added];
		if (!this.activeId) this.activeId = added[0].id;
		this.enqueue(added.map((job) => job.id));
	}

	getJob(id: string) {
		return this.jobs.find((job) => job.id === id);
	}

	private updateJob(id: string, patch: Partial<ImageJob>) {
		this.jobs = this.jobs.map((job) => (job.id === id ? { ...job, ...patch } : job));
	}

	private enqueue(ids: string[], front = false) {
		const fresh = ids.filter((id) => !this.queue.includes(id));
		this.queue = front ? [...fresh, ...this.queue] : [...this.queue, ...fresh];
		this.processing = true;
		void this.drain();
	}

	private resolveWaiters(id: string, blob?: Blob) {
		const pending = this.waiters.get(id);
		if (!pending) return;
		this.waiters.delete(id);
		for (const resolve of pending) resolve(blob);
	}

	private resolveAllWaiters() {
		for (const id of [...this.waiters.keys()]) this.resolveWaiters(id);
	}

	private evictOutputs() {
		let bytes = this.jobs.reduce((sum, job) => sum + (job.outputBlob?.size ?? 0), 0);
		for (const job of this.jobs) {
			if (bytes <= OUTPUT_BUDGET) break;
			if (!job.outputBlob || job.id === this.activeId) continue;
			bytes -= job.outputBlob.size;
			if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
			this.updateJob(job.id, { outputBlob: undefined, outputUrl: undefined });
		}
	}

	async ensureOutput(id: string): Promise<Blob | undefined> {
		const job = this.getJob(id);
		if (!job) return undefined;
		if (job.outputBlob) return job.outputBlob;
		if (!job.outputFormat) return undefined;
		const pending = new Promise<Blob | undefined>((resolve) => {
			const list = this.waiters.get(id) ?? [];
			list.push(resolve);
			this.waiters.set(id, list);
		});
		this.enqueue([id], true);
		return pending;
	}

	private async drain() {
		if (this.draining) return;
		this.draining = true;
		this.processing = true;

		while (this.queue.length > 0) {
			const id = this.queue.shift();
			if (!id) continue;

			const job = this.getJob(id);
			if (!job) continue;

			const runGeneration = this.generation;

			this.updateJob(id, { status: 'decoding', error: undefined, targetMissed: undefined });

			try {
				const source = await this.getSource(job);
				if (!this.getJob(id)) {
					this.decodedCache.forget(id);
					if (source.beforeUrl) URL.revokeObjectURL(source.beforeUrl);
					if (source.thumbUrl) URL.revokeObjectURL(source.thumbUrl);
					continue;
				}
				if (runGeneration !== this.generation) {
					this.resolveWaiters(id);
					this.markStale(id);
					continue;
				}

				this.updateJob(id, {
					status: 'encoding',
					width: source.bitmap.width,
					height: source.bitmap.height,
					meta: source.meta,
					beforeUrl: source.beforeUrl,
					thumbUrl: source.thumbUrl
				});

				const result = await this.encodeJob(job, source.bitmap);
				if (!this.getJob(id)) continue;
				if (runGeneration !== this.generation) {
					this.resolveWaiters(id);
					this.markStale(id);
					continue;
				}

				const previousUrl = this.getJob(id)?.outputUrl;
				if (previousUrl) URL.revokeObjectURL(previousUrl);

				const url = URL.createObjectURL(result.blob);
				this.updateJob(id, {
					status: 'done',
					outputBlob: result.blob,
					outputUrl: url,
					outputFormat: result.format,
					outputSize: result.blob.size,
					outputWidth: result.width,
					outputHeight: result.height,
					usedQuality: result.quality,
					targetMissed: result.targetMissed
				});
				this.resolveWaiters(id, result.blob);
				this.evictOutputs();
			} catch (error) {
				if (runGeneration !== this.generation) {
					this.resolveWaiters(id);
					this.markStale(id);
					continue;
				}

				const previous = this.getJob(id);
				if (previous?.outputUrl) URL.revokeObjectURL(previous.outputUrl);

				this.updateJob(id, {
					status: 'error',
					error: friendlyError(error, job),
					outputBlob: undefined,
					outputUrl: undefined,
					outputFormat: undefined,
					outputSize: undefined,
					outputWidth: undefined,
					outputHeight: undefined,
					usedQuality: undefined,
					targetMissed: undefined
				});
				this.resolveWaiters(id);
			}
		}

		this.draining = false;
		this.processing = false;
	}

	private async getSource(job: ImageJob) {
		const remembered = this.decodedCache.recall(job.id);
		if (remembered) {
			if (job.hasAlpha === undefined) {
				const hasAlpha = await detectAlpha(remembered.bitmap);
				this.updateJob(job.id, { hasAlpha });
			}
			const previews = await this.ensurePreviews(job, remembered.bitmap);
			return {
				bitmap: remembered.bitmap,
				meta: job.meta ?? { width: remembered.bitmap.width, height: remembered.bitmap.height },
				...previews
			};
		}

		let bitmap: ImageBitmap;
		let meta: SourceMeta;

		if (job.isRaw) {
			const raw = await decodeRaw(job.file, {
				halfSize: this.settings().rawHalfSize,
				cameraWb: this.settings().cameraWb
			});
			bitmap = raw.bitmap;
			meta = raw.meta;
		} else {
			bitmap = await decodeStandard(job.file, (this.fallbackDecoder ??= new FallbackDecoder()));
			meta = { width: bitmap.width, height: bitmap.height };
		}

		this.decodedCache.remember(job.id, bitmap);
		const hasAlpha = await detectAlpha(bitmap);
		this.updateJob(job.id, { width: bitmap.width, height: bitmap.height, meta, hasAlpha });

		const previews = await this.ensurePreviews(job, bitmap);
		return { bitmap, meta, ...previews };
	}

	private async ensurePreviews(job: ImageJob, bitmap: ImageBitmap) {
		if (job.beforeUrl && job.thumbUrl) {
			return { beforeUrl: job.beforeUrl, thumbUrl: job.thumbUrl };
		}

		try {
			const previews = await buildPreviews(bitmap);
			this.updateJob(job.id, { beforeUrl: previews.beforeUrl, thumbUrl: previews.thumbUrl });
			return previews;
		} catch {
			return { beforeUrl: job.beforeUrl, thumbUrl: job.thumbUrl };
		}
	}

	private async encodeJob(job: ImageJob, bitmap: ImageBitmap) {
		const settings = this.settings();
		const format = resolveOutputFormat(settings.format, job);
		const size = computeOutputSize(
			bitmap.width,
			bitmap.height,
			settings.resizeMode,
			settings.maxEdge,
			settings.percent
		);
		const targetBytes = settings.targetMode ? Math.max(1024, Math.round(settings.targetKb * 1024)) : undefined;

		const copy = await this.copyBitmap(bitmap, size.width, size.height);
		const result = await (this.encoder ??= new ImageEncoder()).encode({
			bitmap: copy,
			format,
			width: size.width,
			height: size.height,
			quality: settings.quality,
			targetBytes,
			matte: settings.matte
		});

		return { ...result, format };
	}

	private async copyBitmap(bitmap: ImageBitmap, width: number, height: number) {
		try {
			return await createImageBitmap(bitmap, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' });
		} catch {
			const canvas = new OffscreenCanvas(width, height);
			const context = canvas.getContext('2d');
			if (!context) throw new Error('Canvas is unavailable.');
			context.drawImage(bitmap, 0, 0, width, height);
			return canvas.transferToImageBitmap();
		}
	}

	private markStale(id: string) {
		const job = this.getJob(id);
		if (!job) return;
		this.updateJob(id, { status: job.outputUrl ? 'stale' : 'queued' });
	}

	scheduleReprocess() {
		clearTimeout(this.reprocessTimer);
		this.reprocessTimer = setTimeout(() => {
			if (this.jobs.length === 0) return;

			this.generation += 1;
			this.queue = [];

			for (const job of this.jobs) {
				if (job.outputUrl) this.updateJob(job.id, { status: 'stale' });
				else if (job.status === 'error') this.updateJob(job.id, { status: 'queued', error: undefined });
			}

			const ids = this.jobs.map((job) => job.id);
			this.enqueue(this.activeFirst(ids), true);
		}, 380);
	}

	private activeFirst(ids: string[]) {
		if (!this.activeId) return ids;
		return [this.activeId, ...ids.filter((id) => id !== this.activeId)];
	}

	stopProcessing() {
		this.generation += 1;
		this.queue = [];
		this.resolveAllWaiters();
		this.processing = false;

		for (const job of this.jobs) {
			if (job.status === 'decoding' || job.status === 'encoding') this.markStale(job.id);
		}
	}

	/** Picks up the jobs Stop left queued; nothing else re-enqueues them. */
	resumeQueue() {
		const ids = this.jobs.filter((job) => job.status === 'queued').map((job) => job.id);
		if (ids.length > 0) this.enqueue(this.activeFirst(ids));
	}

	invalidateRawSources() {
		untrack(() => {
			for (const job of this.jobs) {
				if (!job.isRaw) continue;
				this.decodedCache.forget(job.id);
				if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
				if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);
				this.updateJob(job.id, { beforeUrl: undefined, thumbUrl: undefined });
			}
		});
	}

	removeJob(id: string) {
		const job = this.getJob(id);
		if (!job) return;

		this.resolveWaiters(id);
		this.queue = this.queue.filter((entry) => entry !== id);
		this.decodedCache.forget(id);
		if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
		if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
		if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);

		const remaining = this.jobs.filter((entry) => entry.id !== id);
		this.jobs = remaining;
		if (this.activeId === id) this.activeId = remaining[0]?.id;
	}

	clearAll() {
		this.generation += 1;
		this.queue = [];
		this.resolveAllWaiters();
		this.processing = false;
		clearTimeout(this.reprocessTimer);

		for (const job of this.jobs) {
			this.decodedCache.forget(job.id);
			if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
			if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
			if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);
		}

		this.jobs = [];
		this.activeId = undefined;
	}

	dispose() {
		this.generation += 1;
		this.queue = [];
		clearTimeout(this.reprocessTimer);
		this.encoder?.dispose();
		this.fallbackDecoder?.dispose();
		for (const job of this.jobs) {
			this.decodedCache.forget(job.id);
			if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
			if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
			if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);
		}
	}
}
