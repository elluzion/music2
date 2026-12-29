<script lang="ts">
	import { saveFile } from '#lib/helpers/download.js';
	import IconAlertCircle from '@tabler/icons-svelte/icons/alert-circle';
	import IconX from '@tabler/icons-svelte/icons/x';
	import { onDestroy } from 'svelte';
	import BuildCard from './_components/build-card.svelte';
	import DropZone from './_components/drop-zone.svelte';
	import SettingsCard from './_components/settings-card.svelte';
	import SourceList from './_components/source-list.svelte';
	import { PdfProcessor } from './_lib/processor.svelte.js';

	const processor = new PdfProcessor();

	let notice = $state('');
	let previousSettings = JSON.stringify(processor.settings);

	$effect(() => {
		const key = JSON.stringify(processor.settings);
		if (key === previousSettings) return;
		previousSettings = key;
		processor.invalidateResult();
	});

	function addFiles(fileList: FileList | null | undefined) {
		if (!fileList) return;

		const rejected = processor.addFiles(fileList);
		if (rejected.length > 0) notice = rejected.join(' ');
	}

	function startOver() {
		processor.clearAll();
		notice = '';
	}

	function download() {
		if (!processor.result) return;
		void saveFile(processor.result.blob, processor.result.fileName);
	}

	onDestroy(() => processor.dispose());
</script>

<svelte:head>
	<title>PDF builder | Elluzion</title>
	<meta
		name="description"
		content="Merge PDFs, turn images into PDF pages, or combine text — one document, in your order, entirely in your browser."
	/>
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
		<h2>PDF builder</h2>
	</div>

	{#if notice || processor.error}
		<div class="flex items-start gap-3 rounded-2xl bg-surface p-4 ring-1 ring-primary/30">
			<IconAlertCircle size={18} class="mt-0.5 shrink-0 text-primary" />
			<p class="grow text-sm">{processor.error || notice}</p>
			<button
				type="button"
				class="shrink-0 cursor-pointer rounded-sm p-0.5 text-secondary transition-colors hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				aria-label="Dismiss message"
				onclick={() => {
					notice = '';
					processor.clearError();
				}}
			>
				<IconX size={15} />
			</button>
		</div>
	{/if}

	{#if processor.items.length === 0}
		<DropZone onfiles={addFiles} />
	{:else}
		<SourceList
			items={processor.items}
			disabled={processor.status === 'building'}
			onmove={(id, direction) => processor.move(id, direction)}
			onreorder={(id, toIndex) => processor.reorder(id, toIndex)}
			onrotate={(id) => processor.rotate(id)}
			onremove={(id) => processor.removeItem(id)}
			onclear={startOver}
			onfiles={addFiles}
		/>

		<BuildCard
			status={processor.status}
			progress={processor.progress}
			progressLabel={processor.progressLabel}
			readyCount={processor.readyItems.length}
			probingCount={processor.probingCount}
			estimatedPages={processor.estimatedPages}
			result={processor.result}
			skipped={processor.skipped}
			ondownload={download}
			onbuild={() => void processor.build()}
			oncancel={() => processor.cancel()}
			onnew={startOver}
		/>

		<SettingsCard
			bind:settings={processor.settings}
			hasImages={processor.items.some((item) => item.kind === 'image')}
			disabled={processor.status === 'building'}
		/>
	{/if}
</div>
