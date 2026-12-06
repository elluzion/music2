<script lang="ts">
	import Button from '#components/common/button.svelte';
	import type { Icon } from '@tabler/icons-svelte';
	import { IconChevronDown } from '@tabler/icons-svelte';
	import { cubicOut } from 'svelte/easing';

	interface Item {
		label: string;
		icon?: Icon;
		/** Small trailing note, such as a file format. */
		trailing?: string;
		href?: string;
		target?: string;
		onclick?: () => void;
	}

	interface Props {
		label: string;
		items: Item[];
		icon?: Icon;
		variant?: 'primary' | 'secondary' | 'surface';
		rounded?: boolean;
		/** Extra classes for the trigger button. */
		class?: string;
		align?: 'start' | 'end';
	}

	let {
		label,
		items,
		icon = undefined,
		variant = 'primary',
		rounded = false,
		class: className = '',
		align = 'start'
	}: Props = $props();

	let root = $state<HTMLDivElement>();
	let open = $state(false);

	$effect(() => {
		if (!open) return;

		const close = (event: PointerEvent) => {
			if (root && !root.contains(event.target as Node)) open = false;
		};

		const escape = (event: KeyboardEvent) => {
			if (event.key !== 'Escape') return;

			open = false;
			root?.querySelector('button')?.focus();
		};

		document.addEventListener('pointerdown', close);
		document.addEventListener('keydown', escape);

		return () => {
			document.removeEventListener('pointerdown', close);
			document.removeEventListener('keydown', escape);
		};
	});

	function focusOut(event: FocusEvent) {
		if (!root || root.contains(event.relatedTarget as Node)) return;
		open = false;
	}

	function select(item: Item) {
		open = false;
		item.onclick?.();
	}

	/** Drop in with a fade and unblur, and reverse on the way out. */
	function drop(_node: HTMLElement, { duration = 160 } = {}) {
		return {
			duration,
			easing: cubicOut,
			css: (t: number) => `opacity: ${t}; filter: blur(${(1 - t) * 6}px); transform: translateY(${(1 - t) * -6}px)`
		};
	}

	const itemClass =
		'flex w-full cursor-pointer items-center justify-between gap-6 rounded-lg px-3 py-2 text-left text-sm font-medium whitespace-nowrap text-onSurface no-underline transition-colors hover:bg-secondary/10';
</script>

{#snippet itemBody(item: Item)}
	<span class="flex items-center gap-2">
		{#if item.icon}
			{@const ItemIcon = item.icon}
			<ItemIcon size={16} />
		{/if}
		{item.label}
	</span>
	{#if item.trailing}
		<span class="rounded-full bg-secondary/15 px-2 py-0.5 font-mono text-[10px] font-bold text-secondary uppercase">
			{item.trailing}
		</span>
	{/if}
{/snippet}

<div bind:this={root} class="relative" onfocusout={focusOut}>
	<Button
		{variant}
		{rounded}
		class="flex items-center justify-center gap-2 {className}"
		hoverAnim
		aria-haspopup="menu"
		aria-expanded={open}
		onclick={() => (open = !open)}
	>
		{#if icon}
			{@const TriggerIcon = icon}
			<TriggerIcon size={16} />
		{/if}
		{label}
		<IconChevronDown size={14} class={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
	</Button>

	{#if open}
		<div
			class="absolute top-full z-30 mt-2 flex w-max min-w-44 flex-col gap-0.5 rounded-xl border border-outline glass p-1 shadow-xl shadow-secondary/15 dark:shadow-black/50"
			class:left-0={align === 'start'}
			class:right-0={align === 'end'}
			role="menu"
			aria-label={label}
			transition:drop
		>
			{#each items as item, i (item.label + i)}
				{#if item.href}
					<a
						href={item.href}
						target={item.target}
						rel={item.target === '_blank' ? 'noreferrer' : undefined}
						role="menuitem"
						class={itemClass}
						onclick={() => (open = false)}
					>
						{@render itemBody(item)}
					</a>
				{:else}
					<button type="button" role="menuitem" class={itemClass} onclick={() => select(item)}>
						{@render itemBody(item)}
					</button>
				{/if}
			{/each}
		</div>
	{/if}
</div>
