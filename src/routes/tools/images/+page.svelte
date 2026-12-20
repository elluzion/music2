<script lang="ts">
	import { IconAlertCircle, IconX } from '@tabler/icons-svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onDestroy, untrack } from 'svelte';
	import DropZone from './_components/drop-zone.svelte';
	import FileStrip from './_components/file-strip.svelte';
	import ModeTabs from './_components/mode-tabs.svelte';
	import QuickSettings from './_components/quick-settings.svelte';
	import ResultCard from './_components/result-card.svelte';
	import { ImageEncoder } from './_lib/encoder-client.js';
	import { isHandheld } from './_lib/capabilities.js';
	import { FallbackDecoder } from './_lib/fallback-decoder.js';
	import { buildPreviews, computeOutputSize, decodeStandard, detectAlpha } from './_lib/decode.js';
	import {
		MAX_FILES,
		createJobId,
		extensionOf,
		formatBytes,
		isRawFile,
		outputFileName,
		resolveOutputFormat,
		sourceFormatLabel
	} from './_lib/formats.js';
	import { decodeRaw } from './_lib/raw.js';
	import type { ImageJob, Mode, Settings, SourceMeta } from './_lib/types.js';
	import { makeZip, uniqueName } from './_lib/zip.js';
	import { MODE_COPY, defaultsFor, modeFromUrl } from './_lib/modes.js';
	import { filterAcceptedFiles } from './_lib/intake.js';
	import { saveFile } from './_lib/download.js';
	import { friendlyError } from './_lib/errors.js';
	import { BitmapCache } from './_lib/bitmap-cache.js';

	const CACHE_BUDGET = isHandheld ? 96 * 1024 * 1024 : 320 * 1024 * 1024;
	const OUTPUT_BUDGET = isHandheld ? 64 * 1024 * 1024 : 256 * 1024 * 1024;
	/** A ZIP holds every entry plus the archive in memory, so phones get less. */
	const ZIP_BUDGET = isHandheld ? 48 * 1024 * 1024 : 120 * 1024 * 1024;

	const initialMode = modeFromUrl(page.url.searchParams);
	const initialSettings = defaultsFor(initialMode);

	let mode = $state<Mode>(initialMode);
	let settings = $state<Settings>({ ...initialSettings });
	let jobs = $state<ImageJob[]>([]);
	let activeId = $state<string>();
	let notice = $state('');
	let processing = $state(false);
	let zipping = $state(false);

	let encoder: ImageEncoder | undefined;
	let fallbackDecoder: FallbackDecoder | undefined;
	let queue: string[] = [];
	let draining = false;
	let generation = 0;
	let reprocessTimer: ReturnType<typeof setTimeout> | undefined;
	let previousSettings = JSON.stringify(initialSettings);
	let previousRaw = `${initialSettings.rawHalfSize}:${initialSettings.cameraWb}`;

	const decodedCache = new BitmapCache(CACHE_BUDGET);
	const waiters = new Map<string, Array<(blob: Blob | undefined) => void>>();

	const modeCopy = $derived(MODE_COPY[mode]);
	const hasRaw = $derived(jobs.some((job) => job.isRaw));
	const activeJob = $derived(jobs.find((job) => job.id === activeId) ?? jobs[0]);
	const readyJobs = $derived(
		jobs.filter((job) => job.outputFormat && (job.status === 'done' || job.status === 'stale'))
	);
	const readyCount = $derived(readyJobs.length);
	const doneCount = $derived(jobs.filter((job) => job.status === 'done').length);
	const queuedCount = $derived(jobs.filter((job) => job.status === 'queued').length);

	$effect(() => {
		const key = JSON.stringify(settings);
		if (key === previousSettings) return;
		previousSettings = key;

		const rawKey = `${settings.rawHalfSize}:${settings.cameraWb}`;
		if (rawKey !== previousRaw) {
			previousRaw = rawKey;
			invalidateRawSources();
		}

		scheduleReprocess();
	});

	$effect(() => {
		const job = jobs.find((entry) => entry.id === activeId);
		if (job && job.status === 'done' && !job.outputUrl && job.outputFormat) void ensureOutput(job.id);
	});

	function selectMode(next: Mode) {
		if (next === mode) return;

		mode = next;
		settings = defaultsFor(next);
		notice = '';

		if (typeof window !== 'undefined') {
			const url = new URL(window.location.href);
			if (next === 'convert') url.searchParams.delete('mode');
			else url.searchParams.set('mode', next);
			void goto(url, { replace: true, shallow: true });
		}
	}

	function resetSettings() {
		settings = defaultsFor(mode);
	}

	function addFiles(fileList: FileList | null | undefined) {
		if (!fileList) return;

		const { accepted, rejected } = filterAcceptedFiles(
			fileList,
			Math.max(0, MAX_FILES - jobs.length)
		);

		notice = rejected.join(' ');

		if (accepted.length === 0) return;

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

		jobs = [...jobs, ...added];
		if (!activeId) activeId = added[0].id;
		enqueue(added.map((job) => job.id));
	}

	function getJob(id: string) {
		return jobs.find((job) => job.id === id);
	}

	function updateJob(id: string, patch: Partial<ImageJob>) {
		jobs = jobs.map((job) => (job.id === id ? { ...job, ...patch } : job));
	}

	function enqueue(ids: string[], front = false) {
		const fresh = ids.filter((id) => !queue.includes(id));
		queue = front ? [...fresh, ...queue] : [...queue, ...fresh];
		processing = true;
		void drain();
	}

	function resolveWaiters(id: string, blob?: Blob) {
		const pending = waiters.get(id);
		if (!pending) return;
		waiters.delete(id);
		for (const resolve of pending) resolve(blob);
	}

	function resolveAllWaiters() {
		for (const id of [...waiters.keys()]) resolveWaiters(id);
	}

	function evictOutputs() {
		let bytes = jobs.reduce((sum, job) => sum + (job.outputBlob?.size ?? 0), 0);
		for (const job of jobs) {
			if (bytes <= OUTPUT_BUDGET) break;
			if (!job.outputBlob || job.id === activeId) continue;
			bytes -= job.outputBlob.size;
			if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
			updateJob(job.id, { outputBlob: undefined, outputUrl: undefined });
		}
	}

	async function ensureOutput(id: string): Promise<Blob | undefined> {
		const job = getJob(id);
		if (!job) return undefined;
		if (job.outputBlob) return job.outputBlob;
		if (!job.outputFormat) return undefined;
		const pending = new Promise<Blob | undefined>((resolve) => {
			const list = waiters.get(id) ?? [];
			list.push(resolve);
			waiters.set(id, list);
		});
		enqueue([id], true);
		return pending;
	}

	async function drain() {
		if (draining) return;
		draining = true;
		processing = true;

		while (queue.length > 0) {
			const id = queue.shift();
			if (!id) continue;

			const job = getJob(id);
			if (!job) continue;

			const runGeneration = generation;

			updateJob(id, { status: 'decoding', error: undefined, targetMissed: undefined });

			try {
				const source = await getSource(job);
				if (!getJob(id)) {
					decodedCache.forget(id);
					if (source.beforeUrl) URL.revokeObjectURL(source.beforeUrl);
					if (source.thumbUrl) URL.revokeObjectURL(source.thumbUrl);
					continue;
				}
				if (runGeneration !== generation) {
					resolveWaiters(id);
					markStale(id);
					continue;
				}

				updateJob(id, {
					status: 'encoding',
					width: source.bitmap.width,
					height: source.bitmap.height,
					meta: source.meta,
					beforeUrl: source.beforeUrl,
					thumbUrl: source.thumbUrl
				});

				const result = await encodeJob(job, source.bitmap);
				if (!getJob(id)) continue;
				if (runGeneration !== generation) {
					resolveWaiters(id);
					markStale(id);
					continue;
				}

				const previousUrl = getJob(id)?.outputUrl;
				if (previousUrl) URL.revokeObjectURL(previousUrl);

				const url = URL.createObjectURL(result.blob);
				updateJob(id, {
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
				resolveWaiters(id, result.blob);
				evictOutputs();
			} catch (error) {
				if (runGeneration !== generation) {
					resolveWaiters(id);
					markStale(id);
					continue;
				}

				const previous = getJob(id);
				if (previous?.outputUrl) URL.revokeObjectURL(previous.outputUrl);

				updateJob(id, {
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
				resolveWaiters(id);
			}
		}

		draining = false;
		processing = false;
	}

	async function getSource(job: ImageJob) {
		const remembered = decodedCache.recall(job.id);
		if (remembered) {
			if (job.hasAlpha === undefined) {
				const hasAlpha = await detectAlpha(remembered.bitmap);
				updateJob(job.id, { hasAlpha });
			}
			const previews = await ensurePreviews(job, remembered.bitmap);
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
				halfSize: settings.rawHalfSize,
				cameraWb: settings.cameraWb
			});
			bitmap = raw.bitmap;
			meta = raw.meta;
		} else {
			bitmap = await decodeStandard(job.file, (fallbackDecoder ??= new FallbackDecoder()));
			meta = { width: bitmap.width, height: bitmap.height };
		}

		decodedCache.remember(job.id, bitmap);
		const hasAlpha = await detectAlpha(bitmap);
		updateJob(job.id, { width: bitmap.width, height: bitmap.height, meta, hasAlpha });

		const previews = await ensurePreviews(job, bitmap);
		return { bitmap, meta, ...previews };
	}

	async function ensurePreviews(job: ImageJob, bitmap: ImageBitmap) {
		if (job.beforeUrl && job.thumbUrl) {
			return { beforeUrl: job.beforeUrl, thumbUrl: job.thumbUrl };
		}

		try {
			const previews = await buildPreviews(bitmap);
			updateJob(job.id, { beforeUrl: previews.beforeUrl, thumbUrl: previews.thumbUrl });
			return previews;
		} catch {
			return { beforeUrl: job.beforeUrl, thumbUrl: job.thumbUrl };
		}
	}

	async function encodeJob(job: ImageJob, bitmap: ImageBitmap) {
		const format = resolveOutputFormat(settings.format, job);
		const size = computeOutputSize(
			bitmap.width,
			bitmap.height,
			settings.resizeMode,
			settings.maxEdge,
			settings.percent
		);
		const targetBytes = settings.targetMode ? Math.max(1024, Math.round(settings.targetKb * 1024)) : undefined;

		const copy = await copyBitmap(bitmap, size.width, size.height);
		const result = await (encoder ??= new ImageEncoder()).encode({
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

	async function copyBitmap(bitmap: ImageBitmap, width: number, height: number) {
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

	function markStale(id: string) {
		const job = getJob(id);
		if (!job) return;
		updateJob(id, { status: job.outputUrl ? 'stale' : 'queued' });
	}

	function scheduleReprocess() {
		clearTimeout(reprocessTimer);
		reprocessTimer = setTimeout(() => {
			if (jobs.length === 0) return;

			generation += 1;
			queue = [];

			for (const job of jobs) {
				if (job.outputUrl) updateJob(job.id, { status: 'stale' });
				else if (job.status === 'error') updateJob(job.id, { status: 'queued', error: undefined });
			}

			const ids = jobs.map((job) => job.id);
			enqueue(activeFirst(ids), true);
		}, 380);
	}

	function activeFirst(ids: string[]) {
		if (!activeId) return ids;
		return [activeId, ...ids.filter((id) => id !== activeId)];
	}

	function stopProcessing() {
		generation += 1;
		queue = [];
		resolveAllWaiters();
		processing = false;

		for (const job of jobs) {
			if (job.status === 'decoding' || job.status === 'encoding') markStale(job.id);
		}
	}

	/** Picks up the jobs Stop left queued; nothing else re-enqueues them. */
	function resumeQueue() {
		const ids = jobs.filter((job) => job.status === 'queued').map((job) => job.id);
		if (ids.length > 0) enqueue(activeFirst(ids));
	}

	function invalidateRawSources() {
		untrack(() => {
			for (const job of jobs) {
				if (!job.isRaw) continue;
				decodedCache.forget(job.id);
				if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
				if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);
				updateJob(job.id, { beforeUrl: undefined, thumbUrl: undefined });
			}
		});
	}

	function removeJob(id: string) {
		const job = getJob(id);
		if (!job) return;

		resolveWaiters(id);
		queue = queue.filter((entry) => entry !== id);
		decodedCache.forget(id);
		if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
		if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
		if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);

		const remaining = jobs.filter((entry) => entry.id !== id);
		jobs = remaining;
		if (activeId === id) activeId = remaining[0]?.id;
	}

	function clearAll() {
		generation += 1;
		queue = [];
		resolveAllWaiters();
		processing = false;
		clearTimeout(reprocessTimer);

		for (const job of jobs) {
			decodedCache.forget(job.id);
			if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
			if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
			if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);
		}

		jobs = [];
		activeId = undefined;
		notice = '';
	}

	async function downloadActive() {
		const job = activeJob;
		if (!job) return;
		const blob = await ensureOutput(job.id);
		const fresh = getJob(job.id);
		if (blob && fresh?.outputFormat) {
			void saveFile(blob, outputFileName(fresh.name, fresh.outputFormat));
		}
	}

	async function downloadAll() {
		if (readyJobs.length < 2) return;

		const total = readyJobs.reduce((sum, job) => sum + (job.outputSize ?? 0), 0);
		if (total > ZIP_BUDGET) {
			notice = `That is too much for one ZIP (${formatBytes(ZIP_BUDGET)}). Download the images one by one.`;
			return;
		}

		zipping = true;
		try {
			const used = new Set<string>();
			const entries: Array<{ name: string; blob: Blob }> = [];
			for (const job of readyJobs) {
				const blob = await ensureOutput(job.id);
				if (!blob) throw new Error('output unavailable');
				entries.push({ name: uniqueName(outputFileName(job.name, job.outputFormat!), used), blob });
			}
			await saveFile(await makeZip(entries), `elluzion-images-${entries.length}.zip`);
		} catch {
			notice = 'Could not build the ZIP file. Try downloading the images one by one.';
		} finally {
			zipping = false;
		}
	}

	onDestroy(() => {
		generation += 1;
		queue = [];
		clearTimeout(reprocessTimer);
		encoder?.dispose();
		fallbackDecoder?.dispose();
		for (const job of jobs) {
			decodedCache.forget(job.id);
			if (job.outputUrl) URL.revokeObjectURL(job.outputUrl);
			if (job.beforeUrl) URL.revokeObjectURL(job.beforeUrl);
			if (job.thumbUrl) URL.revokeObjectURL(job.thumbUrl);
		}
	});
</script>

<svelte:head>
	<title>{modeCopy.title} | Elluzion</title>
	<meta name="description" content={modeCopy.description} />
</svelte:head>

<svelte:body
	ondragover={(event) => event.preventDefault()}
	ondrop={(event) => {
		event.preventDefault();
		addFiles(event.dataTransfer?.files);
	}}
/>

<div class="flex flex-col gap-3">
	<div class="flex flex-col gap-1">
		<h2>{modeCopy.title}</h2>
	</div>

	<ModeTabs {mode} onchange={selectMode} />

	{#if notice}
		<div class="flex items-start gap-3 rounded-2xl bg-surface p-4 ring-1 ring-primary/30">
			<IconAlertCircle size={18} class="mt-0.5 shrink-0 text-primary" />
			<p class="grow text-sm">{notice}</p>
			<button
				type="button"
				class="shrink-0 cursor-pointer rounded-sm p-0.5 text-secondary transition-colors hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				aria-label="Dismiss message"
				onclick={() => (notice = '')}
			>
				<IconX size={15} />
			</button>
		</div>
	{/if}

	{#if jobs.length === 0}
		<DropZone onfiles={addFiles} />
	{:else}
		<FileStrip
			{jobs}
			activeId={activeJob?.id}
			onselect={(id) => (activeId = id)}
			onremove={removeJob}
			onclear={clearAll}
			onfiles={addFiles}
		/>

		<ResultCard
			job={activeJob}
			jobsCount={jobs.length}
			{readyCount}
			{doneCount}
			{queuedCount}
			busy={processing}
			{zipping}
			ondownload={downloadActive}
			ondownloadall={downloadAll}
			onstop={stopProcessing}
			onresume={resumeQueue}
		/>

		<QuickSettings bind:settings {mode} {hasRaw} onreset={resetSettings} />
	{/if}
</div>
