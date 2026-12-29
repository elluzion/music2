<script lang="ts">
	import Button from '#components/common/button.svelte';
	import Spinner from '#components/common/spinner.svelte';
	import IconChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconDownload from '@tabler/icons-svelte/icons/download';
	import IconExternalLink from '@tabler/icons-svelte/icons/external-link';
	import IconFileTypePdf from '@tabler/icons-svelte/icons/file-type-pdf';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import { isIosSafari } from '../_lib/capabilities.js';
	import { formatBytes, pageCountLabel } from '../_lib/formats.js';
	import type { BuildResult } from '../_lib/types.js';

	interface Props {
		status: 'idle' | 'building' | 'done' | 'error';
		progress: number;
		progressLabel: string;
		readyCount: number;
		probingCount: number;
		estimatedPages: number;
		result?: BuildResult;
		skipped: string[];
		ondownload: () => void;
		onbuild: () => void;
		oncancel: () => void;
		onnew: () => void;
	}

	let {
		status,
		progress,
		progressLabel,
		readyCount,
		probingCount,
		estimatedPages,
		result,
		skipped,
		ondownload,
		onbuild,
		oncancel,
		onnew
	}: Props = $props();

	let showPreview = $state(false);

	const building = $derived(status === 'building');
	const percent = $derived(Math.round(Math.min(1, Math.max(0, progress)) * 100));
</script>

<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4" aria-label="Build PDF">
	{#if building}
		<div class="flex items-center gap-2">
			<Spinner />
			<span class="min-w-0 flex-1 truncate text-sm font-medium" role="status">{progressLabel || 'Building…'}</span>
			<button
				type="button"
				class="shrink-0 cursor-pointer font-mono text-xs font-bold text-secondary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				onclick={oncancel}
			>
				Cancel
			</button>
		</div>
		<div class="flex items-center gap-2" aria-hidden="true">
			<div class="h-1 grow overflow-hidden rounded-full bg-surfaceVariant">
				<div
					class="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
					style="width: {percent}%"
				></div>
			</div>
			<span class="font-mono text-xs text-secondary tabular-nums">{percent}%</span>
		</div>
	{:else if result}
		<div class="flex items-start gap-3">
			<span class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-surfaceVariant/60 text-secondary">
				<IconFileTypePdf size={20} />
			</span>
			<span class="flex min-w-0 flex-1 flex-col gap-0.5">
				<span class="truncate text-sm font-semibold" title={result.fileName}>{result.fileName}</span>
				<span class="font-mono text-xs text-secondary tabular-nums">
					{pageCountLabel(result.pages)} · {formatBytes(result.size)}
				</span>
			</span>
		</div>

		{#if showPreview}
			<div class="overflow-hidden rounded-xl bg-surfaceVariant/50 ring-1 ring-surfaceVariant ring-inset">
				<iframe title="Preview of {result.fileName}" src={result.url} class="h-80 w-full border-0"></iframe>
			</div>
		{/if}

		<div class="flex flex-wrap items-center gap-2">
			<Button variant="primary" class="flex h-12! flex-1 items-center justify-center gap-2" onclick={ondownload}>
				<IconDownload size={16} />
				Download PDF
			</Button>
			{#if isIosSafari}
				<a
					href={result.url}
					target="_blank"
					rel="noopener"
					class="flex h-12 cursor-pointer items-center gap-1.5 rounded-lg bg-surfaceVariant px-3.5 text-sm font-medium text-onSurface transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				>
					Preview
					<IconExternalLink size={15} />
				</a>
			{:else}
				<button
					type="button"
					aria-expanded={showPreview}
					class="flex h-12 cursor-pointer items-center gap-1.5 rounded-lg bg-surfaceVariant px-3.5 text-sm font-medium transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
					onclick={() => (showPreview = !showPreview)}
				>
					Preview
					<IconChevronDown size={15} class="transition-transform duration-200 {showPreview ? 'rotate-180' : ''}" />
				</button>
			{/if}
			<button
				type="button"
				class="flex h-12 cursor-pointer items-center gap-1.5 rounded-lg bg-transparent px-2 text-sm font-medium text-secondary underline-offset-2 transition-colors hover:text-onSurface hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				onclick={onnew}
			>
				<IconPlus size={15} />
				New document
			</button>
		</div>

		{#if skipped.length > 0}
			<div class="flex flex-col gap-1">
				{#each skipped as line (line)}
					<p class="text-xs leading-relaxed text-primary">{line} It was left out of this document.</p>
				{/each}
			</div>
		{/if}
	{:else}
		<Button
			variant="primary"
			class="flex h-12! w-full items-center justify-center gap-2"
			disabled={readyCount === 0 || probingCount > 0}
			onclick={onbuild}
		>
			<IconFileTypePdf size={16} />
			Build PDF
		</Button>
		<p class="text-center font-mono text-xs text-secondary tabular-nums" aria-live="polite">
			{#if readyCount === 0}
				Add at least one readable file
			{:else if probingCount > 0}
				Checking {probingCount} {probingCount === 1 ? 'file' : 'files'}…
			{:else}
				{readyCount}
				{readyCount === 1 ? 'file' : 'files'} · {pageCountLabel(estimatedPages)}
			{/if}
		</p>
	{/if}
</section>
