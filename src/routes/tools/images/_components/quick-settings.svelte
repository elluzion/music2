<script lang="ts">
	import Chip from '#components/common/chip.svelte';
	import Slider from '#components/common/slider.svelte';
	import IconAdjustments from '@tabler/icons-svelte/icons/adjustments';
	import IconChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconRefresh from '@tabler/icons-svelte/icons/refresh';
	import { FORMAT_CHOICES } from '../_lib/formats.js';
	import type { Mode, Settings } from '../_lib/types.js';

	interface Props {
		settings: Settings;
		mode: Mode;
		hasRaw: boolean;
		onreset: () => void;
	}

	let { settings = $bindable(), mode, hasRaw, onreset }: Props = $props();

	let open = $state(false);

	const edgePresets = [1280, 1920, 2560, 3840];
	const targetPresets = [
		{ kb: 100, label: '100 KB' },
		{ kb: 250, label: '250 KB' },
		{ kb: 500, label: '500 KB' },
		{ kb: 1024, label: '1 MB' }
	];

	const matteOptions = [
		{ value: '#ffffff', label: 'White' },
		{ value: '#0d0d0f', label: 'Black' },
		{ value: '#ede7e4', label: 'Paper' }
	] as const;

	const isPng = $derived(settings.format === 'png');

	$effect(() => {
		// Collapse the extras when the tool changes so the panel stays short.
		if (mode) open = false;
	});

	function clampNumber(value: number, min: number, max: number) {
		if (!Number.isFinite(value)) return min;
		return Math.min(max, Math.max(min, Math.round(value)));
	}
</script>

{#snippet label(text: string, hint?: string)}
	<div class="flex items-baseline justify-between gap-2">
		<span class="text-xs font-medium text-secondary">{text}</span>
		{#if hint}<span class="font-mono text-xs text-secondary/80">{hint}</span>{/if}
	</div>
{/snippet}

{#snippet formatRow()}
	<div class="flex flex-col gap-2">
		{@render label('Format')}
		<div class="flex flex-wrap gap-1.5" role="group" aria-label="Output format">
			{#each FORMAT_CHOICES as item (item.id)}
				<Chip size="md" selected={settings.format === item.id} onclick={() => (settings.format = item.id)}>
					{item.label}
				</Chip>
			{/each}
		</div>
		{#if isPng}
			<span class="text-xs leading-relaxed text-secondary">
				PNG stays lossless. Pick WebP or AVIF for a smaller photo.
			</span>
		{:else if settings.format === 'source'}
			<span class="text-xs leading-relaxed text-secondary">
				Keeps JPG, PNG, WebP and AVIF. Other formats become JPG or PNG.
			</span>
		{/if}
	</div>
{/snippet}

{#snippet qualityRow()}
	<div class="flex flex-col gap-2.5">
		<div class="flex items-baseline justify-between">
			<span class="text-xs font-medium text-secondary">Quality</span>
			<span class="font-mono text-xs font-bold tabular-nums">{settings.quality}</span>
		</div>
		<Slider wide min={1} max={100} step={1} bind:value={settings.quality} />
	</div>
{/snippet}

{#snippet sizeRow()}
	<div class="flex flex-col gap-2">
		{@render label('Size')}
		<div class="flex flex-wrap gap-1.5" role="group" aria-label="Resize mode">
			<Chip size="md" selected={settings.resizeMode === 'none'} onclick={() => (settings.resizeMode = 'none')}>
				Original
			</Chip>
			<Chip size="md" selected={settings.resizeMode === 'longest'} onclick={() => (settings.resizeMode = 'longest')}>
				Long edge
			</Chip>
			<Chip size="md" selected={settings.resizeMode === 'percent'} onclick={() => (settings.resizeMode = 'percent')}>
				Percent
			</Chip>
		</div>

		{#if settings.resizeMode === 'longest'}
			<div class="flex flex-wrap items-center gap-1.5">
				<label class="relative flex items-center">
					<input
						type="number"
						min="16"
						max="20000"
						step="16"
						bind:value={settings.maxEdge}
						onblur={() => (settings.maxEdge = clampNumber(settings.maxEdge, 16, 20000))}
						class="h-10 w-24 rounded-lg bg-surfaceVariant/60 pr-8 pl-3 font-mono text-sm tabular-nums ring-1 ring-surfaceVariant ring-inset focus:ring-2 focus:ring-primary/60 focus:outline-none"
						aria-label="Longest edge in pixels"
					/>
					<span class="pointer-events-none absolute right-2.5 font-mono text-xs text-secondary">px</span>
				</label>
				{#each edgePresets as edge (edge)}
					<Chip selected={settings.maxEdge === edge} onclick={() => (settings.maxEdge = edge)}>
						{edge}
					</Chip>
				{/each}
			</div>
		{:else if settings.resizeMode === 'percent'}
			<div class="flex items-center gap-3">
				<Slider wide min={10} max={100} step={1} bind:value={settings.percent} />
				<span class="w-9 shrink-0 text-right font-mono text-sm font-bold tabular-nums">{settings.percent}%</span>
			</div>
		{:else}
			<span class="text-xs leading-relaxed text-secondary">Exports at the original dimensions.</span>
		{/if}
	</div>
{/snippet}

{#snippet targetRow()}
	<div class="flex flex-col gap-2">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="text-xs font-medium text-secondary">How small?</span>
			<div class="flex gap-1.5" role="group" aria-label="Compression method">
				<Chip size="md" selected={!settings.targetMode} onclick={() => (settings.targetMode = false)}>Quality</Chip>
				<Chip size="md" selected={settings.targetMode} onclick={() => (settings.targetMode = true)}>Target size</Chip>
			</div>
		</div>

		{#if settings.targetMode && isPng}
			<span class="text-xs leading-relaxed text-secondary">
				PNG is lossless, so a target size cannot apply. Pick JPG, WebP or AVIF.
			</span>
		{:else if settings.targetMode}
			<div class="flex flex-wrap items-center gap-1.5">
				<label class="relative flex items-center">
					<input
						type="number"
						min="10"
						max="50000"
						step="10"
						bind:value={settings.targetKb}
						onblur={() => (settings.targetKb = clampNumber(settings.targetKb, 10, 50000))}
						class="h-10 w-24 rounded-lg bg-surfaceVariant/60 pr-8 pl-3 font-mono text-sm tabular-nums ring-1 ring-surfaceVariant ring-inset focus:ring-2 focus:ring-primary/60 focus:outline-none"
						aria-label="Target size in kilobytes"
					/>
					<span class="pointer-events-none absolute right-2.5 font-mono text-xs text-secondary">KB</span>
				</label>
				{#each targetPresets as preset (preset.kb)}
					<Chip selected={settings.targetKb === preset.kb} onclick={() => (settings.targetKb = preset.kb)}>
						{preset.label}
					</Chip>
				{/each}
			</div>
			<span class="text-xs leading-relaxed text-secondary">
				Uses the highest quality that still fits. Some images cannot get this small.
			</span>
		{:else}
			{@render qualityRow()}
		{/if}
	</div>
{/snippet}

{#snippet matteRow()}
	{#if settings.format === 'jpeg' || settings.format === 'source'}
		<div class="flex flex-col gap-2">
			{@render label('Background for transparency', 'JPG')}
			<div class="flex flex-wrap gap-1.5" role="group" aria-label="Background for transparent areas">
				{#each matteOptions as option (option.value)}
					<Chip size="md" selected={settings.matte === option.value} onclick={() => (settings.matte = option.value)}>
						<span
							class="mr-1.5 h-3 w-3 shrink-0 rounded-full ring-1 ring-black/10"
							style="background-color: {option.value}"
							aria-hidden="true"
						></span>
						{option.label}
					</Chip>
				{/each}
			</div>
		</div>
	{/if}
{/snippet}

{#snippet rawRow()}
	{#if hasRaw}
		<div class="flex flex-col gap-2">
			{@render label('RAW quality', 'ARW · CR2 · NEF · DNG')}
			<div class="flex flex-wrap gap-1.5" role="group" aria-label="RAW decode quality">
				<Chip size="md" selected={!settings.rawHalfSize} onclick={() => (settings.rawHalfSize = false)}>Full</Chip>
				<Chip size="md" selected={settings.rawHalfSize} onclick={() => (settings.rawHalfSize = true)}>
					Half · faster
				</Chip>
			</div>
			<label class="flex min-h-9 items-center gap-2 text-sm">
				<input
					type="checkbox"
					bind:checked={settings.cameraWb}
					class="h-4 w-4"
					style="accent-color: var(--color-primary)"
				/>
				Use the camera's white balance
			</label>
		</div>
	{/if}
{/snippet}

<section class="flex flex-col gap-4 rounded-2xl bg-surface p-4" aria-label="Output settings">
	<div class="flex items-baseline justify-between gap-3">
		<h3 class="py-0 text-lg font-semibold">Output</h3>
		<button
			type="button"
			class="flex cursor-pointer items-center gap-1.5 font-mono text-xs font-bold text-secondary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			onclick={onreset}
		>
			<IconRefresh size={12} />
			Reset
		</button>
	</div>

	{#if mode === 'compress'}
		{@render targetRow()}
		{@render formatRow()}
	{:else if mode === 'resize'}
		{@render sizeRow()}
	{:else}
		{@render formatRow()}
		{#if !isPng}{@render qualityRow()}{/if}
	{/if}

	<button
		type="button"
		aria-expanded={open}
		class="flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl bg-surfaceVariant/50 px-3 text-sm font-medium transition-colors hover:bg-surfaceVariant focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
		onclick={() => (open = !open)}
	>
		<span class="flex items-center gap-2"><IconAdjustments size={15} /> More options</span>
		<IconChevronDown size={15} class="text-secondary transition-transform duration-200 {open ? 'rotate-180' : ''}" />
	</button>

	{#if open}
		<div class="flex flex-col gap-5 pt-1">
			{#if mode !== 'resize'}{@render sizeRow()}{/if}
			{#if mode === 'resize'}
				{@render formatRow()}
				{#if !isPng}{@render qualityRow()}{/if}
			{/if}
			{@render matteRow()}
			{@render rawRow()}
		</div>
	{/if}
</section>
