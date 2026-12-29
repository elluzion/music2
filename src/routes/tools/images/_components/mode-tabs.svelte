<script lang="ts">
	import IconArrowsDiagonal2 from '@tabler/icons-svelte/icons/arrows-diagonal-2';
	import IconArrowsDiagonalMinimize2 from '@tabler/icons-svelte/icons/arrows-diagonal-minimize-2';
	import IconPhoto from '@tabler/icons-svelte/icons/photo';
	import type { Mode } from '../_lib/types.js';

	interface Props {
		mode: Mode;
		onchange: (mode: Mode) => void;
	}

	let { mode, onchange }: Props = $props();

	const modes = [
		{ id: 'convert', label: 'Convert', icon: IconPhoto },
		{ id: 'compress', label: 'Compress', icon: IconArrowsDiagonalMinimize2 },
		{ id: 'resize', label: 'Resize', icon: IconArrowsDiagonal2 }
	] as const;
</script>

<div class="flex gap-1 rounded-full bg-surfaceVariant/60 p-1" role="group" aria-label="Image tool">
	{#each modes as item (item.id)}
		{@const Icon = item.icon}
		<button
			type="button"
			aria-pressed={mode === item.id}
			class="flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 text-sm font-medium transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			class:bg-surface={mode === item.id}
			class:text-onSurface={mode === item.id}
			class:text-secondary={mode !== item.id}
			onclick={() => onchange(item.id)}
		>
			<Icon size={16} class="shrink-0" />
			<span>{item.label}</span>
		</button>
	{/each}
</div>
