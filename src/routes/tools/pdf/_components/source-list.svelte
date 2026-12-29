<script lang="ts">
	import Spinner from '#components/common/spinner.svelte';
	import IconChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconChevronUp from '@tabler/icons-svelte/icons/chevron-up';
	import IconFileText from '@tabler/icons-svelte/icons/file-text';
	import IconFileTypePdf from '@tabler/icons-svelte/icons/file-type-pdf';
	import IconGripVertical from '@tabler/icons-svelte/icons/grip-vertical';
	import IconPhoto from '@tabler/icons-svelte/icons/photo';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconRotateClockwise from '@tabler/icons-svelte/icons/rotate-clockwise';
	import IconX from '@tabler/icons-svelte/icons/x';
	import { flip } from 'svelte/animate';
	import { ACCEPTED_INPUT, formatBytes } from '../_lib/formats.js';
	import type { PdfSourceItem } from '../_lib/types.js';

	interface Props {
		items: PdfSourceItem[];
		disabled: boolean;
		onmove: (id: string, direction: -1 | 1) => void;
		onreorder: (id: string, toIndex: number) => void;
		onrotate: (id: string) => void;
		onremove: (id: string) => void;
		onclear: () => void;
		onfiles: (files: FileList | null | undefined) => void;
	}

	let { items, disabled, onmove, onreorder, onrotate, onremove, onclear, onfiles }: Props = $props();

	let input = $state<HTMLInputElement>();
	let draggingId = $state<string | undefined>();
	let dropIndex = $state<number | undefined>();

	const iconButton =
		'grid h-7 w-7 shrink-0 cursor-pointer place-items-center rounded-full text-secondary transition-colors hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-35';

	const totalSize = $derived(items.reduce((sum, item) => sum + item.size, 0));

	const reducedMotion = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	function handleDrop(index: number) {
		if (draggingId) onreorder(draggingId, index);
		draggingId = undefined;
		dropIndex = undefined;
	}
</script>

<section class="flex flex-col gap-2" aria-label="Files">
	<div class="flex items-baseline justify-between gap-3 px-1">
		<span class="text-sm font-semibold">
			Files
			<span class="font-mono text-xs font-normal text-secondary tabular-nums"
				>{items.length} · {formatBytes(totalSize)}</span
			>
		</span>
		<button
			type="button"
			class="cursor-pointer font-mono text-xs font-bold text-secondary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			onclick={onclear}
		>
			Remove all
		</button>
	</div>

	<input
		bind:this={input}
		type="file"
		accept={ACCEPTED_INPUT}
		multiple
		class="sr-only"
		onchange={(event) => {
			onfiles(event.currentTarget.files);
			event.currentTarget.value = '';
		}}
	/>

	<div class="flex flex-col gap-1.5">
		{#each items as item, index (item.id)}
			<div
				role="group"
				aria-label="File {index + 1}: {item.name}"
				animate:flip={{ duration: reducedMotion ? 0 : 180 }}
				class="flex items-center gap-1.5 rounded-2xl bg-surface p-2 transition-[box-shadow] duration-150 {dropIndex ===
				index
					? 'ring-2 ring-primary ring-inset'
					: ''} {draggingId === item.id ? 'opacity-50' : ''}"
				ondragover={(event) => {
					event.preventDefault();
					dropIndex = index;
				}}
				ondragleave={() => {
					if (dropIndex === index) dropIndex = undefined;
				}}
				ondrop={(event) => {
					event.preventDefault();
					handleDrop(index);
				}}
			>
				<span class="w-5 shrink-0 text-center font-mono text-xs text-secondary tabular-nums" aria-hidden="true">
					{index + 1}
				</span>

				<button
					type="button"
					class="grid h-9 w-6 shrink-0 cursor-grab place-items-center rounded-lg text-secondary transition-colors hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none active:cursor-grabbing"
					draggable={!disabled}
					aria-label="Drag to reorder {item.name}"
					title="Drag to reorder"
					{disabled}
					ondragstart={(event) => {
						draggingId = item.id;
						if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
					}}
					ondragend={() => {
						draggingId = undefined;
						dropIndex = undefined;
					}}
				>
					<IconGripVertical size={15} />
				</button>

				<span
					class="grid h-13 w-13 shrink-0 place-items-center overflow-hidden rounded-xl bg-surfaceVariant/50 text-secondary"
					aria-hidden="true"
				>
					{#if item.thumbUrl}
						<img src={item.thumbUrl} alt="" class="h-full w-full object-cover" draggable="false" />
					{:else if item.kind === 'pdf'}
						<IconFileTypePdf size={20} />
					{:else if item.kind === 'text'}
						<IconFileText size={20} />
					{:else}
						<IconPhoto size={20} />
					{/if}
				</span>

				<span class="flex min-w-0 flex-1 flex-col gap-0.5 px-1">
					<span class="truncate text-sm font-semibold" title={item.name}>{item.name}</span>
					{#if item.status === 'error'}
						<span class="text-xs leading-relaxed text-primary">{item.error}</span>
					{:else}
						<span class="truncate font-mono text-xs text-secondary" title={item.detail}>
							{item.detail}{item.rotation ? ` · rotated ${item.rotation}°` : ''}
							{#if item.status === 'probing'}
								· checking…{/if}
						</span>
					{/if}
				</span>

				{#if item.status === 'probing'}
					<Spinner />
				{/if}

				<span class="flex shrink-0 flex-col">
					<button
						type="button"
						class={iconButton}
						aria-label="Move {item.name} up"
						title="Move up"
						disabled={disabled || index === 0}
						onclick={() => onmove(item.id, -1)}
					>
						<IconChevronUp size={15} />
					</button>
					<button
						type="button"
						class={iconButton}
						aria-label="Move {item.name} down"
						title="Move down"
						disabled={disabled || index === items.length - 1}
						onclick={() => onmove(item.id, 1)}
					>
						<IconChevronDown size={15} />
					</button>
				</span>

				{#if item.kind !== 'text'}
					<button
						type="button"
						class={iconButton}
						aria-label="Rotate {item.name} by 90 degrees"
						title="Rotate 90°"
						{disabled}
						onclick={() => onrotate(item.id)}
					>
						<IconRotateClockwise size={15} />
					</button>
				{/if}

				<button
					type="button"
					class={iconButton}
					aria-label="Remove {item.name}"
					title="Remove"
					{disabled}
					onclick={() => onremove(item.id)}
				>
					<IconX size={15} />
				</button>
			</div>
		{/each}

		<button
			type="button"
			class="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-surface text-sm font-medium text-secondary ring-1 ring-surfaceVariant transition-colors ring-inset hover:text-onSurface hover:ring-secondary/40 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			{disabled}
			onclick={() => input?.click()}
		>
			<IconPlus size={16} />
			Add more files
		</button>
	</div>
</section>
