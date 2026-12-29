<script lang="ts">
	import IconAlertCircle from '@tabler/icons-svelte/icons/alert-circle';
	import IconX from '@tabler/icons-svelte/icons/x';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { onDestroy } from 'svelte';
	import DropZone from './_components/drop-zone.svelte';
	import FileStrip from './_components/file-strip.svelte';
	import ModeTabs from './_components/mode-tabs.svelte';
	import QuickSettings from './_components/quick-settings.svelte';
	import ResultCard from './_components/result-card.svelte';
	import { isHandheld } from './_lib/capabilities.js';
	import { MAX_FILES, formatBytes, outputFileName } from './_lib/formats.js';
	import { filterAcceptedFiles } from './_lib/intake.js';
	import { MODE_COPY, defaultsFor, modeFromUrl } from './_lib/modes.js';
	import { saveFile } from '#lib/helpers/download.js';
	import { ImageProcessor } from './_lib/processor.svelte.js';
	import type { Mode, Settings } from './_lib/types.js';
	import { makeZip, uniqueName } from './_lib/zip.js';

	/** A ZIP holds every entry plus the archive in memory, so phones get less. */
	const ZIP_BUDGET = isHandheld ? 48 * 1024 * 1024 : 120 * 1024 * 1024;

	const initialMode = modeFromUrl(page.url.searchParams);
	const initialSettings = defaultsFor(initialMode);

	let mode = $state<Mode>(initialMode);
	let settings = $state<Settings>({ ...initialSettings });
	let notice = $state('');
	let zipping = $state(false);
	let previousSettings = JSON.stringify(initialSettings);
	let previousRaw = `${initialSettings.rawHalfSize}:${initialSettings.cameraWb}`;

	const processor = new ImageProcessor({ settings: () => settings });

	const modeCopy = $derived(MODE_COPY[mode]);

	$effect(() => {
		const key = JSON.stringify(settings);
		if (key === previousSettings) return;
		previousSettings = key;

		const rawKey = `${settings.rawHalfSize}:${settings.cameraWb}`;
		if (rawKey !== previousRaw) {
			previousRaw = rawKey;
			processor.invalidateRawSources();
		}

		processor.scheduleReprocess();
	});

	$effect(() => {
		const job = processor.jobs.find((entry) => entry.id === processor.activeId);
		if (job && job.status === 'done' && !job.outputUrl && job.outputFormat) void processor.ensureOutput(job.id);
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

		const { accepted, rejected } = filterAcceptedFiles(fileList, Math.max(0, MAX_FILES - processor.jobs.length));

		notice = rejected.join(' ');

		if (accepted.length === 0) return;

		processor.addJobs(accepted);
	}

	function clearAll() {
		processor.clearAll();
		notice = '';
	}

	async function downloadActive() {
		const job = processor.activeJob;
		if (!job) return;
		const blob = await processor.ensureOutput(job.id);
		const fresh = processor.getJob(job.id);
		if (blob && fresh?.outputFormat) {
			void saveFile(blob, outputFileName(fresh.name, fresh.outputFormat));
		}
	}

	async function downloadAll() {
		if (processor.readyJobs.length < 2) return;

		const total = processor.readyJobs.reduce((sum, job) => sum + (job.outputSize ?? 0), 0);
		if (total > ZIP_BUDGET) {
			notice = `That is too much for one ZIP (${formatBytes(ZIP_BUDGET)}). Download the images one by one.`;
			return;
		}

		zipping = true;
		try {
			const used = new Set<string>();
			const entries: Array<{ name: string; blob: Blob }> = [];
			for (const job of processor.readyJobs) {
				const blob = await processor.ensureOutput(job.id);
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

	onDestroy(() => processor.dispose());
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

	{#if processor.jobs.length === 0}
		<DropZone onfiles={addFiles} />
	{:else}
		<FileStrip
			jobs={processor.jobs}
			activeId={processor.activeJob?.id}
			onselect={(id) => (processor.activeId = id)}
			onremove={(id) => processor.removeJob(id)}
			onclear={clearAll}
			onfiles={addFiles}
		/>

		<ResultCard
			job={processor.activeJob}
			jobsCount={processor.jobs.length}
			readyCount={processor.readyCount}
			doneCount={processor.doneCount}
			queuedCount={processor.queuedCount}
			busy={processor.processing}
			{zipping}
			ondownload={downloadActive}
			ondownloadall={downloadAll}
			onstop={() => processor.stopProcessing()}
			onresume={() => processor.resumeQueue()}
		/>

		<QuickSettings bind:settings {mode} hasRaw={processor.hasRaw} onreset={resetSettings} />
	{/if}
</div>
