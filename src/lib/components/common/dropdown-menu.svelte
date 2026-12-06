<script lang="ts">
	import Button from '#components/common/button.svelte';
	import type { Icon } from '@tabler/icons-svelte';
	import { IconChevronDown } from '@tabler/icons-svelte';
	import { cubicOut } from 'svelte/easing';

	interface Item {
		label: string;
		/** Makes the item a choice that is written back to `value`. */
		value?: string;
		icon?: Icon;
		/** Small trailing note, such as a file format. */
		trailing?: string;
		href?: string;
		target?: string;
		onclick?: () => void;
	}

	interface Props {
		/** Fixed trigger label; without it the selected item's label is shown. */
		label?: string;
		items: Item[];
		icon?: Icon;
		value?: string;
		onchange?: (value: string) => void;
		variant?: 'plain' | 'primary' | 'secondary' | 'surface';
		rounded?: boolean;
		/** Extra classes for the trigger. */
		class?: string;
		align?: 'start' | 'end';
		chevron?: 'start' | 'end';
	}

	let {
		label = undefined,
		items,
		icon = undefined,
		value = $bindable(),
		onchange = undefined,
		variant = 'primary',
		rounded = false,
		class: className = '',
		align = 'start',
		chevron = 'end'
	}: Props = $props();

	let root = $state<HTMLDivElement>();
	let open = $state(false);

	let buttonVariant = $derived(variant === 'plain' ? 'primary' : variant);
	let selected = $derived(value === undefined ? undefined : items.find((item) => item.value === value));
	let triggerLabel = $derived(selected?.label ?? label ?? '');
	let chevronClass = $derived(open ? 'rotate-180 transition-transform' : 'transition-transform');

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

		if (item.value !== undefined) {
			value = item.value;
			onchange?.(item.value);
		}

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

	function itemClasses(item: Item) {
		return item.value !== undefined && item.value === value ? `${itemClass} bg-secondary/10` : itemClass;
	}
</script>

{#snippet triggerContent(size: number)}
	{#if chevron === 'start'}
		<IconChevronDown {size} class={chevronClass} />
	{/if}
	{#if icon}
		{@const TriggerIcon = icon}
		<TriggerIcon size={16} />
	{/if}
	{triggerLabel}
	{#if chevron === 'end'}
		<IconChevronDown {size} class={chevronClass} />
	{/if}
{/snippet}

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
	{#if variant === 'plain'}
		<button
			type="button"
			class="flex cursor-pointer items-center gap-4 py-2 text-secondary {className}"
			aria-haspopup="menu"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			{@render triggerContent(24)}
		</button>
	{:else}
		<Button
			variant={buttonVariant}
			{rounded}
			class="flex items-center justify-center gap-2 {className}"
			hoverAnim
			aria-haspopup="menu"
			aria-expanded={open}
			onclick={() => (open = !open)}
		>
			{@render triggerContent(14)}
		</Button>
	{/if}

	{#if open}
		<div
			class="absolute top-full z-30 mt-2 flex w-max min-w-44 flex-col gap-0.5 rounded-xl border border-outline glass p-1 shadow-xl shadow-secondary/15 dark:shadow-black/50"
			class:left-0={align === 'start'}
			class:right-0={align === 'end'}
			role="menu"
			aria-label={label ?? 'Options'}
			transition:drop
		>
			{#each items as item, i (item.label + i)}
				{#if item.href}
					<a
						href={item.href}
						target={item.target}
						rel={item.target === '_blank' ? 'noreferrer' : undefined}
						role="menuitem"
						class={itemClasses(item)}
						onclick={() => (open = false)}
					>
						{@render itemBody(item)}
					</a>
				{:else}
					<button type="button" role="menuitem" class={itemClasses(item)} onclick={() => select(item)}>
						{@render itemBody(item)}
					</button>
				{/if}
			{/each}
		</div>
	{/if}
</div>
