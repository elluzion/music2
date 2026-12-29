<script lang="ts">
	import IconFileUpload from '@tabler/icons-svelte/icons/file-upload';
	import IconUpload from '@tabler/icons-svelte/icons/upload';
	import IconWaveSine from '@tabler/icons-svelte/icons/wave-sine';
	import { ALLOWED_EXTENSIONS, MAX_FILE_SIZE, formatFileSize, isSupportedAudioFile } from '../_lib/utils.js';

	interface Props {
		isLoading: boolean;
		statusMessage: string;
		/** Overall progress of the batch, 0 to 1. */
		progress: number;
		/** 1-based position of the track being analyzed and how many are queued. */
		trackPosition?: { index: number; total: number };
		onSubmit: (files: File[], rejected: string[]) => void;
	}

	let { isLoading, statusMessage, progress, trackPosition, onSubmit }: Props = $props();

	let input = $state<HTMLInputElement>();
	let isDragging = $state(false);

	const acceptedTypes = ALLOWED_EXTENSIONS.map((extension) => `.${extension}`).join(',');
	const formatLabel = 'MP3 · WAV · FLAC · OGG · M4A';

	function submit(fileList: FileList | null | undefined) {
		if (!fileList || isLoading) return;

		const files: File[] = [];
		const rejected: string[] = [];

		for (const file of Array.from(fileList)) {
			if (!isSupportedAudioFile(file)) {
				rejected.push(`"${file.name}" is not a supported audio file (${formatLabel}).`);
				continue;
			}

			if (file.size > MAX_FILE_SIZE) {
				rejected.push(`"${file.name}" is larger than ${formatFileSize(MAX_FILE_SIZE)}.`);
				continue;
			}

			files.push(file);
		}

		onSubmit(files, rejected);

		// Allow selecting the same files again.
		if (input) input.value = '';
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		isDragging = false;
		submit(event.dataTransfer?.files);
	}

	function handleDragLeave(event: DragEvent) {
		if (!event.currentTarget || !(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
			isDragging = false;
		}
	}

	let detail = $derived.by(() => {
		if (isLoading) {
			const percent = `${Math.round(progress * 100)}%`;
			return trackPosition && trackPosition.total > 1
				? `${trackPosition.index} of ${trackPosition.total} · ${percent}`
				: percent;
		}

		return formatLabel;
	});
</script>

<div
	class="relative flex h-26 w-full items-center justify-center overflow-hidden rounded-2xl bg-surfaceVariant/40 ring-1 ring-surfaceVariant transition-[background-color,box-shadow] duration-200 ring-inset {isDragging
		? 'bg-surfaceVariant/80 ring-2 ring-primary'
		: 'hover:bg-surfaceVariant/60'}"
	role="group"
	aria-label="Audio file upload"
	ondragover={(event) => {
		event.preventDefault();
		if (!isLoading) isDragging = true;
	}}
	ondragleave={handleDragLeave}
	ondrop={handleDrop}
>
	<!-- Progress fill -->
	<div
		class="pointer-events-none absolute inset-y-0 left-0 bg-primary/15 transition-[width] duration-300 ease-out"
		style="width: {Math.min(100, Math.max(0, progress * 100))}%"
		aria-hidden="true"
	></div>

	<button
		type="button"
		class="relative flex h-full w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-0 bg-transparent px-6 text-center focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none focus-visible:ring-inset disabled:cursor-progress"
		disabled={isLoading}
		onclick={() => input?.click()}
	>
		<span class="flex items-center gap-2 font-medium" aria-live="polite">
			{#if isLoading}
				<IconWaveSine size={24} class="animate-pulse" />
			{:else if isDragging}
				<IconFileUpload size={24} />
			{:else}
				<IconUpload size={24} />
			{/if}
			<span>
				{isLoading ? statusMessage || 'Analyzing' : 'Drop audio files or click to browse'}
			</span>
		</span>
		<span class="font-mono text-xs text-secondary tabular-nums">
			{detail}
		</span>
	</button>

	<input
		bind:this={input}
		id="audio-file-upload"
		type="file"
		accept={acceptedTypes}
		multiple
		class="sr-only"
		disabled={isLoading}
		onchange={(event) => submit(event.currentTarget.files)}
	/>
</div>
