<script lang="ts">
	import Button from '#components/common/button.svelte';
	import Spinner from '#components/common/spinner.svelte';
	import IconAlertCircle from '@tabler/icons-svelte/icons/alert-circle';
	import IconArrowsLeftRight from '@tabler/icons-svelte/icons/arrows-left-right';
	import IconDownload from '@tabler/icons-svelte/icons/download';
	import IconFileZip from '@tabler/icons-svelte/icons/file-zip';
	import IconPhoto from '@tabler/icons-svelte/icons/photo';
	import { OUTPUT_FORMATS, formatBytes, formatDimensions, metaSummary } from '../_lib/formats.js';
	import type { ImageJob } from '../_lib/types.js';

	interface Props {
		job?: ImageJob;
		jobsCount: number;
		readyCount: number;
		doneCount: number;
		queuedCount: number;
		busy: boolean;
		zipping: boolean;
		ondownload: () => void;
		ondownloadall: () => void;
		onstop: () => void;
		onresume: () => void;
	}

	let {
		job,
		jobsCount,
		readyCount,
		doneCount,
		queuedCount,
		busy,
		zipping,
		ondownload,
		ondownloadall,
		onstop,
		onresume
	}: Props = $props();

	let split = $state(50);
	let lastId = $state('');

	$effect(() => {
		if (job?.id !== lastId) {
			lastId = job?.id ?? '';
			split = 50;
		}
	});

	const outputLabel = $derived(job?.outputFormat ? OUTPUT_FORMATS[job.outputFormat].label : '');
	const saved = $derived(job?.outputSize && job.size ? Math.round((1 - job.outputSize / job.size) * 100) : undefined);
	const facts = $derived(metaSummary(job?.meta));
	const working = $derived(job?.status === 'decoding' || job?.status === 'encoding');
	const dimensions = $derived(
		job?.width && job?.height
			? `${formatDimensions(job.width, job.height)}${
					job.outputWidth && job.outputHeight && (job.outputWidth !== job.width || job.outputHeight !== job.height)
						? ` → ${formatDimensions(job.outputWidth, job.outputHeight)}`
						: ''
				}`
			: ''
	);
	const detail = $derived([job?.sourceFormat, dimensions, ...facts].filter(Boolean).join(' · '));
</script>

<section class="flex flex-col rounded-2xl bg-surface p-2" aria-label="Result">
	<div class="compare relative aspect-[3/2] w-full overflow-hidden rounded-xl">
		<div class="absolute inset-0 {job?.hasAlpha ? 'checkerboard' : 'bg-surfaceVariant/50'}" aria-hidden="true"></div>

		{#if job?.beforeUrl}
			<img
				src={job.beforeUrl}
				alt="Original {job.name}"
				class="absolute inset-0 h-full w-full object-contain"
				draggable="false"
			/>
		{:else if !job || job.status === 'queued' || job.status === 'decoding'}
			<div class="absolute inset-0 grid place-items-center text-secondary">
				<IconPhoto size={28} />
			</div>
		{/if}

		{#if job?.outputUrl}
			<img
				src={job.outputUrl}
				alt="Converted {job.name}"
				class="absolute inset-0 h-full w-full object-contain"
				style="clip-path: inset(0 0 0 {split}%)"
				draggable="false"
			/>
		{/if}

		{#if job?.status === 'error'}
			<div class="absolute inset-0 z-10 grid place-items-center bg-background/75 p-6 backdrop-blur-sm">
				<div class="flex max-w-xs flex-col items-center gap-2 text-center">
					<IconAlertCircle size={22} class="text-primary" />
					<span class="text-sm font-medium">Could not convert this file</span>
					<span class="text-xs leading-relaxed text-secondary">{job.error}</span>
				</div>
			</div>
		{:else if working}
			<div class="absolute inset-0 z-10 grid place-items-center bg-background/30">
				<span class="flex items-center gap-2 rounded-full bg-surface/95 px-3 py-1.5 font-mono text-xs font-bold">
					<Spinner size={12} />
					{job?.status === 'decoding' ? 'Decoding' : 'Converting'}
				</span>
			</div>
		{/if}

		{#if job?.beforeUrl}
			<span
				class="pointer-events-none absolute top-2 left-2 z-30 rounded-full bg-background/80 px-2.5 py-1 font-mono text-xs font-bold backdrop-blur-sm"
			>
				Original
			</span>
		{/if}

		{#if job?.outputUrl}
			<span
				class="pointer-events-none absolute top-2 right-2 z-30 rounded-full bg-background/80 px-2.5 py-1 font-mono text-xs font-bold backdrop-blur-sm"
			>
				{job.outputFormat === 'png' ? outputLabel : `${outputLabel} · q${job.usedQuality ?? '—'}`}
			</span>

			<span
				class="pointer-events-none absolute inset-y-0 z-20 w-0.5 -translate-x-1/2 bg-onBackground/60"
				style="left: {split}%"
				aria-hidden="true"
			></span>
			<span
				class="pointer-events-none absolute top-1/2 z-30 grid h-8 w-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-surface text-onSurface shadow-sm ring-1 ring-onBackground/10"
				style="left: {split}%"
				aria-hidden="true"
			>
				<IconArrowsLeftRight size={14} />
			</span>

			<input
				type="range"
				min="0"
				max="100"
				step="1"
				bind:value={split}
				aria-label="Compare original and converted image"
				class="absolute inset-0 z-20 h-full w-full cursor-ew-resize opacity-0"
			/>
		{/if}
	</div>

	<div class="flex flex-col gap-2 px-1.5 py-2.5">
		<div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
			<span class="min-w-0 truncate text-sm font-semibold" title={job?.name}>{job?.name ?? 'No image'}</span>
			<span class="ml-auto shrink-0 font-mono text-xs text-secondary tabular-nums">
				{formatBytes(job?.size)}
				{#if job?.outputSize}
					<span class="font-bold text-onSurface">→ {formatBytes(job.outputSize)}</span>
					{#if saved !== undefined}
						<span class="font-bold {saved >= 0 ? 'text-primary' : ''}">
							· {saved >= 0 ? `−${saved}%` : `+${Math.abs(saved)}%`}
						</span>
					{/if}
				{/if}
			</span>
		</div>

		{#if detail}
			<span class="truncate font-mono text-xs text-secondary" title={detail}>{detail}</span>
		{/if}

		{#if job?.targetMissed}
			<span class="text-xs font-medium text-primary">The target size is not reachable for this image.</span>
		{/if}

		<div class="mt-1 flex flex-wrap items-center gap-2">
			<Button
				variant="primary"
				class="flex h-10! items-center gap-2"
				disabled={!job?.outputFormat}
				onclick={ondownload}
			>
				<IconDownload size={16} />
				Download{outputLabel ? ` ${outputLabel}` : ''}
			</Button>

			{#if readyCount > 1}
				<Button
					variant="surface"
					class="flex h-10! items-center gap-2 bg-surfaceVariant!"
					disabled={zipping}
					onclick={ondownloadall}
				>
					<IconFileZip size={16} />
					{zipping ? 'Zipping…' : `All ${readyCount} as ZIP`}
				</Button>
			{/if}

			{#if busy}
				<button
					type="button"
					class="ml-auto cursor-pointer px-1 font-mono text-xs font-bold text-secondary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
					onclick={onstop}
				>
					Stop
				</button>
			{:else if queuedCount > 0}
				<button
					type="button"
					class="ml-auto cursor-pointer px-1 font-mono text-xs font-bold text-secondary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
					onclick={onresume}
				>
					Resume
				</button>
			{/if}
		</div>

		{#if busy}
			<div class="flex items-center gap-2" aria-hidden="true">
				<div class="h-1 grow overflow-hidden rounded-full bg-surfaceVariant">
					<div
						class="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
						style="width: {jobsCount > 0 ? (doneCount / jobsCount) * 100 : 0}%"
					></div>
				</div>
				<span class="font-mono text-xs text-secondary tabular-nums">{doneCount}/{jobsCount}</span>
			</div>
		{/if}
	</div>
</section>

<style lang="postcss">
	@reference '../../../../app.css';

	.checkerboard {
		background-color: var(--color-surfaceVariant);
		background-image:
			linear-gradient(45deg, color-mix(in oklab, var(--color-background) 55%, transparent) 25%, transparent 25%),
			linear-gradient(-45deg, color-mix(in oklab, var(--color-background) 55%, transparent) 25%, transparent 25%),
			linear-gradient(45deg, transparent 75%, color-mix(in oklab, var(--color-background) 55%, transparent) 75%),
			linear-gradient(-45deg, transparent 75%, color-mix(in oklab, var(--color-background) 55%, transparent) 75%);
		background-position:
			0 0,
			0 8px,
			8px -8px,
			-8px 0;
		background-size: 16px 16px;
	}

	.compare:has(input:focus-visible) {
		box-shadow: 0 0 0 2px var(--color-primary);
	}
</style>
