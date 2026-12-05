<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		children: Snippet;
		/** Hue in degrees (0-359) for a tinted chip. Omit for the neutral chip. */
		hue?: number;
		/** `sm` for static labels, `md` for interactive filters. */
		size?: 'sm' | 'md';
		/** Set for toggle chips; `false` means another chip is selected. Omit for a plain chip. */
		selected?: boolean;
		/** Renders a button when provided, a span otherwise. */
		onclick?: (event: MouseEvent) => void;
		class?: string;
	}

	let {
		children,
		hue = undefined,
		size = 'sm',
		selected = undefined,
		onclick = undefined,
		class: className = ''
	}: Props = $props();

	let classes = $derived(
		[
			'chip',
			`chip-${size}`,
			hue === undefined ? 'chip-neutral' : 'chip-tinted',
			selected ? 'chip-selected' : '',
			onclick ? 'chip-interactive' : '',
			className
		].join(' ')
	);
	let style = $derived(hue === undefined ? undefined : `--chip-hue: ${hue}`);
</script>

{#if onclick}
	<button type="button" class={classes} {style} aria-pressed={selected} {onclick}>
		{@render children()}
	</button>
{:else}
	<span class={classes} {style}>
		{@render children()}
	</span>
{/if}

<style lang="postcss">
	@reference '../../../app.css';

	.chip {
		--chip-ink: oklch(0.46 0.085 var(--chip-hue, 0));
		@apply inline-flex items-center rounded-full font-mono text-xs leading-none font-bold whitespace-nowrap;
	}

	:global(html.dark) .chip {
		--chip-ink: oklch(0.79 0.075 var(--chip-hue, 0));
	}

	.chip-sm {
		@apply px-2.5 py-1.5;
	}

	.chip-md {
		@apply min-h-10 px-3.5 py-1;
	}

	.chip-neutral {
		@apply bg-surfaceVariant text-onBackground;
	}

	.chip-tinted {
		color: var(--chip-ink);
		background-color: color-mix(in oklab, var(--chip-ink) 10%, transparent);
	}

	.chip-interactive {
		@apply cursor-pointer;
		transition:
			background-color 150ms ease-out,
			box-shadow 150ms ease-out,
			color 150ms ease-out;
	}

	.chip-neutral.chip-interactive:hover,
	.chip-neutral.chip-interactive.chip-selected {
		background-color: color-mix(in oklab, var(--color-onBackground) 10%, var(--color-surfaceVariant));
	}

	.chip-tinted.chip-interactive:hover,
	.chip-tinted.chip-interactive.chip-selected {
		background-color: color-mix(in oklab, var(--chip-ink) 16%, transparent);
	}

	.chip-selected {
		box-shadow: inset 0 0 0 1.5px currentColor;
	}

	.chip-interactive:focus-visible {
		outline: 2px solid var(--color-primary);
		outline-offset: 2px;
	}
</style>
