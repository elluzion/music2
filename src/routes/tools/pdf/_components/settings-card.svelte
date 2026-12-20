<script lang="ts">
	import Chip from '#components/common/chip.svelte';
	import Slider from '#components/common/slider.svelte';
	import type { Matte, PageSizeId, PdfSettings } from '../_lib/types.js';

	interface Props {
		settings: PdfSettings;
		hasImages: boolean;
	}

	let { settings = $bindable(), hasImages }: Props = $props();

	const pageSizes: { id: PageSizeId; label: string; hint: string }[] = [
		{ id: 'fit', label: 'Fit content', hint: 'Keeps each PDF page and image at its own size.' },
		{ id: 'a4', label: 'A4', hint: 'Places every page on A4, centered on the background below.' },
		{ id: 'letter', label: 'Letter', hint: 'Places every page on US Letter, centered on the background below.' }
	];

	const edgePresets = [
		{ px: 0, label: 'Original' },
		{ px: 1920, label: '1920 px' },
		{ px: 2560, label: '2560 px' },
		{ px: 3840, label: '3840 px' }
	];

	const mattes: { value: Matte; label: string }[] = [
		{ value: '#ffffff', label: 'White' },
		{ value: '#ede7e4', label: 'Paper' },
		{ value: '#0d0d0f', label: 'Black' }
	];

	const pageHint = $derived(pageSizes.find((size) => size.id === settings.pageSize)?.hint ?? '');
</script>

{#snippet label(text: string, hint?: string)}
	<div class="flex items-baseline justify-between gap-2">
		<span class="text-xs font-medium text-secondary">{text}</span>
		{#if hint}<span class="font-mono text-xs text-secondary/80">{hint}</span>{/if}
	</div>
{/snippet}

<section class="flex flex-col gap-4 rounded-2xl bg-surface p-4" aria-label="Output settings">
	<h3 class="py-0 text-lg font-semibold">Output</h3>

	<div class="flex flex-col gap-2">
		{@render label('Page size')}
		<div class="flex flex-wrap gap-1.5" role="group" aria-label="Page size">
			{#each pageSizes as size (size.id)}
				<Chip size="md" selected={settings.pageSize === size.id} onclick={() => (settings.pageSize = size.id)}>
					{size.label}
				</Chip>
			{/each}
		</div>
		<span class="text-xs leading-relaxed text-secondary">{pageHint}</span>
	</div>

	<div class="flex flex-col gap-2">
		{@render label('Title', 'optional')}
		<input
			type="text"
			bind:value={settings.title}
			placeholder="Document title"
			aria-label="Document title"
			maxlength="120"
			class="h-10 w-full rounded-lg bg-surfaceVariant/60 px-3 text-sm ring-1 ring-surfaceVariant ring-inset placeholder:text-secondary/70 focus:ring-2 focus:ring-primary/60 focus:outline-none"
		/>
		<span class="text-xs leading-relaxed text-secondary">
			Becomes the PDF title and file name. Empty uses the first file's name.
		</span>
	</div>

	{#if hasImages}
		<div class="flex flex-col gap-2.5">
			<div class="flex items-baseline justify-between">
				<span class="text-xs font-medium text-secondary">Image quality</span>
				<span class="font-mono text-xs font-bold tabular-nums">{settings.quality}</span>
			</div>
			<Slider wide min={0} max={100} step={1} bind:value={settings.quality} />
			<span class="text-xs leading-relaxed text-secondary">
				Applies when an image is re-encoded or resized. Untouched JPG and PNG files keep their bytes.
			</span>
		</div>

		<div class="flex flex-col gap-2">
			{@render label('Image size')}
			<div class="flex flex-wrap gap-1.5" role="group" aria-label="Maximum image edge in pixels">
				{#each edgePresets as preset (preset.px)}
					<Chip size="md" selected={settings.maxEdge === preset.px} onclick={() => (settings.maxEdge = preset.px)}>
						{preset.label}
					</Chip>
				{/each}
			</div>
		</div>

		<div class="flex flex-col gap-2">
			{@render label('Background')}
			<div class="flex flex-wrap gap-1.5" role="group" aria-label="Background for transparency and normalized pages">
				{#each mattes as matte (matte.value)}
					<Chip size="md" selected={settings.matte === matte.value} onclick={() => (settings.matte = matte.value)}>
						<span
							class="mr-1.5 h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10"
							style="background-color: {matte.value}"
							aria-hidden="true"
						></span>
						{matte.label}
					</Chip>
				{/each}
			</div>
		</div>
	{/if}
</section>
