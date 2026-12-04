<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		children: Snippet;
		/** Accessible name for the set of chips. */
		label: string;
		/** `group` for filters; `list` when the chips are labels on one item. */
		as?: 'group' | 'list';
		class?: string;
	}

	let { children, label, as = 'group', class: className = '' }: Props = $props();
</script>

{#if as === 'list'}
	<ul class={`chip-group ${className}`} aria-label={label}>
		{@render children()}
	</ul>
{:else}
	<div class={`chip-group ${className}`} role="group" aria-label={label}>
		{@render children()}
	</div>
{/if}

<style lang="postcss">
	@reference '../../../app.css';

	.chip-group {
		@apply flex flex-wrap items-center gap-1.5;
	}
</style>
