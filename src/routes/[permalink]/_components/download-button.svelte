<script lang="ts">
	import Button from '#components/common/button.svelte';
	import type { DownloadLink } from '#lib/types/song.js';
	import { IconChevronDown, IconDownload } from '@tabler/icons-svelte';
	import { cubicOut } from 'svelte/easing';

	/** Drop in with a fade and unblur; Svelte's blur transition has no movement. */
	function drop(_node: HTMLElement, { duration = 160 } = {}) {
		return {
			duration,
			easing: cubicOut,
			css: (t: number) => `opacity: ${t}; filter: blur(${(1 - t) * 6}px); transform: translateY(${(1 - t) * -6}px)`
		};
	}

	interface Props {
		links: DownloadLink[];
	}

	let { links }: Props = $props();

	let root = $state<HTMLDivElement>();
	let open = $state(false);

	let multiple = $derived(links.length > 1);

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

	function openLink(url: string) {
		open = false;
		window.open(url, '_blank', 'noopener,noreferrer');
	}
</script>

{#if links.length > 0}
	{#if multiple}
		<div bind:this={root} class="relative">
			<Button
				variant="primary"
				rounded
				class="flex h-10! items-center justify-center gap-2 px-3!"
				hoverAnim
				aria-haspopup="menu"
				aria-expanded={open}
				onclick={() => (open = !open)}
			>
				<IconDownload size={16} />
				Download
				<IconChevronDown size={14} class={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
			</Button>

			{#if open}
				<div
					class="absolute top-full left-0 z-30 mt-2 flex w-max min-w-44 flex-col gap-0.5 rounded-xl border border-outline glass p-1 shadow-xl shadow-secondary/15 dark:shadow-black/50"
					role="menu"
					aria-label="Download options"
					transition:drop
				>
					{#each links as link (link.url)}
						<a
							href={link.url}
							target="_blank"
							rel="noreferrer"
							role="menuitem"
							class="flex items-center justify-between gap-6 rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap text-onSurface no-underline transition-colors hover:bg-secondary/10"
							onclick={() => (open = false)}
						>
							<span>{link.edit}</span>
							<span
								class="rounded-full bg-secondary/15 px-2 py-0.5 font-mono text-[10px] font-bold text-secondary uppercase"
							>
								{link.format}
							</span>
						</a>
					{/each}
				</div>
			{/if}
		</div>
	{:else}
		<Button
			variant="primary"
			rounded
			class="flex h-10! items-center justify-center gap-2 px-3!"
			hoverAnim
			onclick={() => openLink(links[0].url)}
		>
			<IconDownload size={16} />
			Download
		</Button>
	{/if}
{/if}
