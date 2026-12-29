<script lang="ts">
	import IconFileUpload from '@tabler/icons-svelte/icons/file-upload';
	import IconUpload from '@tabler/icons-svelte/icons/upload';
	import { ACCEPTED_INPUT } from '../_lib/formats.js';

	interface Props {
		onfiles: (files: FileList | null | undefined) => void;
	}

	let { onfiles }: Props = $props();

	let input = $state<HTMLInputElement>();
	let dragging = $state(false);

	function submit(fileList: FileList | null | undefined) {
		onfiles(fileList);
		if (input) input.value = '';
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		dragging = false;
		submit(event.dataTransfer?.files);
	}

	function handleLeave(event: DragEvent) {
		if (!event.currentTarget || !(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) {
			dragging = false;
		}
	}
</script>

<div
	class="relative h-56 w-full overflow-hidden rounded-2xl bg-surfaceVariant/40 ring-1 ring-surfaceVariant transition-[background-color,box-shadow] duration-200 ring-inset"
	class:ring-2={dragging}
	class:ring-primary={dragging}
	class:bg-surfaceVariant={dragging}
	role="group"
	aria-label="Image upload"
	ondragover={(event) => {
		event.preventDefault();
		dragging = true;
	}}
	ondragleave={handleLeave}
	ondrop={handleDrop}
>
	<button
		type="button"
		class="relative flex h-full w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-0 bg-transparent px-5 text-center focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none focus-visible:ring-inset"
		onclick={() => input?.click()}
	>
		<span class="flex items-center gap-2 font-medium">
			{#if dragging}
				<IconFileUpload size={28} />
			{:else}
				<IconUpload size={28} />
			{/if}
			<span>{dragging ? 'Drop to add' : 'Drop images or click to browse'}</span>
		</span>
		<span class="font-mono text-xs text-secondary">JPG · PNG · WebP · AVIF · HEIC · TIFF · RAW</span>
		<span class="text-xs leading-relaxed text-secondary/80">
			HEIC and TIFF use a built-in decoder · files stay on this device
		</span>
	</button>

	<input
		bind:this={input}
		type="file"
		accept={ACCEPTED_INPUT}
		multiple
		class="sr-only"
		onchange={(event) => submit(event.currentTarget.files)}
	/>
</div>
