<script lang="ts">
	import Card from '#components/common/card.svelte';
	import ChipGroup from '#components/common/chip-group.svelte';
	import Chip from '#components/common/chip.svelte';
	import { hueFromString } from '#lib/helpers/colors.js';
	import { flip } from 'svelte/animate';
	import { cubicOut } from 'svelte/easing';
	import type { TransitionConfig } from 'svelte/transition';

	interface ShelfParams {
		distance?: number;
		duration?: number;
		easing?: (t: number) => number;
	}

	function motionOff() {
		return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	/** A card rises into place when it enters. */
	function shelfIn(
		_node: Element,
		{ distance = 6, duration = 220, easing = cubicOut }: ShelfParams = {}
	): TransitionConfig {
		if (motionOff()) return { duration: 0 };

		return {
			duration,
			easing,
			css: (t) => {
				const u = 1 - t;
				return `opacity: ${t}; transform: translateY(${u * distance}px) scale(${0.985 + t * 0.015}); filter: blur(${u * 3}px)`;
			}
		};
	}

	/**
	 * A leaving card dissolves in place. It must not animate `transform`: Svelte pins
	 * outgoing list items with a transform so the list can reflow, and animating it
	 * would drop the card back onto the first slot.
	 */
	function shelfOut(_node: Element, { duration = 150, easing = cubicOut }: ShelfParams = {}): TransitionConfig {
		if (motionOff()) return { duration: 0 };

		return {
			duration,
			easing,
			css: (t, u) => `opacity: ${t}; filter: blur(${u * 3}px)`
		};
	}

	const tools: {
		title: string;
		description: string;
		href: string;
		tags: string[];
	}[] = [
		{
			title: 'Audio analyzer',
			description: 'Get key, tempo and loudness from an audio file',
			href: '/tools/analyzer',
			tags: ['Audio', 'Analysis']
		},
		{
			title: 'PDF builder',
			description: 'Merge PDFs and turn images or text into one document',
			href: '/tools/pdf',
			tags: ['PDF', 'Merge', 'Convert']
		},
		{
			title: 'Image converter',
			description: 'Convert photos and camera RAW to JPG, PNG, WebP or AVIF',
			href: '/tools/images?mode=convert',
			tags: ['Image', 'RAW', 'Convert']
		},
		{
			title: 'Image compressor',
			description: 'Shrink photos to a quality level or a target file size',
			href: '/tools/images?mode=compress',
			tags: ['Image', 'Compress']
		},
		{
			title: 'Image resizer',
			description: 'Scale photos down to the dimensions you need',
			href: '/tools/images?mode=resize',
			tags: ['Image', 'Resize']
		}
	];

	const tags = [...new Set(tools.flatMap((tool) => tool.tags))];

	let activeTag = $state<string | null>(null);
	let visibleTools = $derived.by(() => {
		const tag = activeTag;
		return tag ? tools.filter((tool) => tool.tags.includes(tag)) : tools;
	});
</script>

<svelte:head>
	<title>Tools | Elluzion</title>
	<meta
		name="description"
		content="Browser-based production tools by Elluzion — a local audio analyzer, an image studio for converting, compressing and resizing photos, and a PDF builder for merging documents."
	/>
</svelte:head>

<div class="flex flex-col gap-3">
	<h2>Tools</h2>

	<ChipGroup label="Filter tools by tag">
		<Chip size="md" selected={activeTag === null} onclick={() => (activeTag = null)}>All</Chip>
		{#each tags as tag (tag)}
			<Chip
				size="md"
				hue={hueFromString(tag)}
				selected={activeTag === tag}
				onclick={() => (activeTag = activeTag === tag ? null : tag)}
			>
				{tag}
			</Chip>
		{/each}
	</ChipGroup>

	<p class="sr-only" aria-live="polite">
		{visibleTools.length}
		{visibleTools.length === 1 ? 'tool' : 'tools'} shown
	</p>

	<div class="flex flex-col gap-2">
		{#each visibleTools as tool (tool.href)}
			<div in:shelfIn={{ distance: 6 }} out:shelfOut={{ duration: 150 }} animate:flip={{ duration: 180 }}>
				<Card href={tool.href}>
					<span class="pt-0 font-display font-semibold">{tool.title}</span>
					<p class="text-sm font-medium">{tool.description}</p>
					<ChipGroup as="list" label="Tags" class="mt-3">
						{#each tool.tags as tag (tag)}
							<li class="list-none">
								<Chip hue={hueFromString(tag)}>{tag}</Chip>
							</li>
						{/each}
					</ChipGroup>
				</Card>
			</div>
		{/each}
	</div>
</div>
