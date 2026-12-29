<script lang="ts">
	import { storedState } from '#lib/state/stored-state.svelte.js';
	import IconAlertCircle from '@tabler/icons-svelte/icons/alert-circle';
	import { onDestroy, onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import FileUploadInput from './_components/file-upload-input.svelte';
	import HistoryList from './_components/history-list.svelte';
	import ResultReport from './_components/result-report.svelte';
	import TrackSleeve from './_components/track-sleeve.svelte';
	import type { AnalysisRecord, LiveAnalysis, WorkerData } from './_lib/types.js';
	import { buildWaveform, estimateBitrate, getProcessedAudio, type ProcessedAudio } from './_lib/utils.js';
	import AnalysisWorkerAdapter from './_lib/worker-adapter.js';

	/** Completed analyses for this tab. The audio files themselves are not stored. */
	const MAX_HISTORY = 12;

	const history = storedState<AnalysisRecord[]>('analyzer:history', [], 'session');

	let queue = $state<File[]>([]);
	let current = $state<LiveAnalysis>();
	let processing = $state(false);
	let selectedId = $state<string>();
	let mounted = $state(false);

	let progress = $state(0);
	let statusMessage = $state('');
	let batchDone = $state(0);
	let batchTotal = $state(0);
	let errorMessage = $state('');

	let adapter: AnalysisWorkerAdapter | undefined;
	let destroyed = false;

	let overallProgress = $derived(processing && batchTotal > 0 ? Math.min(1, (batchDone + progress) / batchTotal) : 0);
	let trackPosition = $derived(
		processing ? { index: Math.min(batchDone + 1, batchTotal), total: batchTotal } : undefined
	);
	/** A clicked history entry, or the live analysis. */
	let activeId = $derived.by(() => {
		if (selectedId) return selectedId;
		if (batchTotal > 1) return undefined;
		return current?.id;
	});
	/** The live analysis while one runs, otherwise the selected saved result. */
	let display = $derived.by(() => {
		if (!activeId) return undefined;
		if (current?.id === activeId) return current;

		const record = history.value.find((item) => item.id === activeId);
		if (!record) return undefined;
		return { ...record, file: undefined, info: { duration: record.duration, channels: record.channels } };
	});

	onMount(() => (mounted = true));

	function analyze(files: File[], rejected: string[]) {
		errorMessage = rejected.join(' ');
		selectedId = undefined;

		if (files.length === 0) return;

		batchDone = 0;
		batchTotal = files.length;
		queue = files;
		void processQueue();
	}

	async function processQueue() {
		if (processing) return;

		processing = true;

		while (!destroyed && queue.length > 0) {
			const file = queue[0];
			queue = queue.slice(1);

			const id = crypto.randomUUID();
			current = { id, file, name: file.name, size: file.size, type: file.type, result: {} };
			progress = 0.02;
			statusMessage = 'Decoding audio';

			try {
				const record = await analyzeFile(file, id);
				if (destroyed) return;

				saveRecord(record);
			} catch (error) {
				if (destroyed) return;
				current = undefined;
				errorMessage = `${errorMessage} ${file.name}: ${friendlyError(error)}`.trim();
			} finally {
				if (!destroyed) batchDone += 1;
			}
		}

		if (destroyed) return;

		processing = false;
		if (batchTotal > 1) current = undefined;
		statusMessage = '';
		batchDone = 0;
		batchTotal = 0;
	}

	async function analyzeFile(file: File, id: string): Promise<AnalysisRecord> {
		const processed = await getProcessedAudio(file);
		if (destroyed) throw new Error('Analysis was cancelled.');

		const peaks = buildWaveform(processed.left);
		const bitrate = estimateBitrate(file.name, file.size, processed.duration);
		const info = { duration: processed.duration, channels: processed.channels };

		current = { id, file, name: file.name, size: file.size, type: file.type, info, bitrate, peaks, result: {} };
		progress = 0.05;
		statusMessage = 'Starting analysis';

		const result = await runWorker(processed, id);

		return {
			id,
			name: file.name,
			size: file.size,
			type: file.type,
			...info,
			bitrate,
			peaks,
			result,
			createdAt: Date.now()
		};
	}

	function runWorker(processed: ProcessedAudio, id: string) {
		return new Promise<WorkerData>((resolve, reject) => {
			const worker = new AnalysisWorkerAdapter();
			adapter = worker;

			let data: WorkerData = {};
			let settled = false;

			function finish(error?: string) {
				if (settled) return;
				settled = true;

				worker.kill();
				if (adapter === worker) adapter = undefined;

				if (error) reject(new Error(error));
				else resolve(data);
			}

			worker.onUpdate((update) => {
				if (destroyed) return;

				if (update.status) {
					statusMessage = update.status.checkpoint;
					progress = update.status.progress;
				}

				if (update.data) {
					data = { ...data, ...update.data };
					if (current?.id === id) current = { ...current, result: data };
				}
			});

			worker.onError((message) => finish(message));
			worker.onFinished(() => finish());
			worker.invoke({ left: processed.left, right: processed.right });
		});
	}

	function saveRecord(record: AnalysisRecord) {
		history.value = [record, ...history.value].slice(0, MAX_HISTORY);
	}

	function removeRecord(id: string) {
		if (current?.id === id) current = undefined;
		if (selectedId === id) selectedId = undefined;
		history.value = history.value.filter((record) => record.id !== id);
	}

	function friendlyError(error: unknown) {
		const message = error instanceof Error ? error.message : String(error);

		if (/decode|arraybuffer|encoding|unsupported|corrupt/i.test(message)) {
			return 'The file could not be decoded. It may be corrupted or use an audio codec your browser does not support.';
		}

		return message || 'Something went wrong while analyzing this file.';
	}

	function hasResult(result: WorkerData) {
		return Boolean(result.keyData || result.tempo || result.loudness);
	}

	onDestroy(() => {
		destroyed = true;
		adapter?.kill();
	});
</script>

<svelte:head>
	<title>Audio analyzer | Elluzion</title>
	<meta name="description" content="Analyze the key, tempo and loudness of audio files locally in your browser." />
</svelte:head>

<div class="flex flex-col gap-1">
	<h2>Audio analyzer</h2>
</div>

<FileUploadInput isLoading={processing} {statusMessage} progress={overallProgress} {trackPosition} onSubmit={analyze} />

{#if errorMessage}
	<div class="flex items-start gap-3 rounded-2xl bg-surface p-4 ring-1 ring-primary/30">
		<IconAlertCircle size={20} class="shrink-0 text-primary" />
		<p class="text-sm">{errorMessage}</p>
	</div>
{/if}

{#if mounted && display}
	{#key display.id}
		<TrackSleeve
			file={display.file}
			name={display.name}
			size={display.size}
			type={display.type}
			info={display.info}
			bitrate={display.bitrate}
			peaks={display.peaks}
		/>

		{#if hasResult(display.result)}
			<ResultReport result={display.result} />
		{/if}
	{/key}
{/if}

{#if mounted && history.value.length > 0}
	<div in:fly={{ y: -16, opacity: 0, duration: 180 }} out:fly={{ y: -16, opacity: 0, duration: 180 }}>
		<HistoryList
			records={history.value}
			{activeId}
			onSelect={(id) => (selectedId = selectedId === id ? undefined : id)}
			onRemove={removeRecord}
		/>
	</div>
{/if}
