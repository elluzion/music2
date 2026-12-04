<script lang="ts">
	import PlayerWidget from '#components/player-widget.svelte';
	import Button from '#components/ui/button.svelte';
	import { resolvePlatform } from '#lib/data/platforms.js';
	import { dominantColor, hexToHue, quadrantColors } from '#lib/helpers/colors.js';
	import { joinList } from '#lib/helpers/text.js';
	import { page } from '$app/state';
	import { onDestroy, onMount } from 'svelte';
	import SongInfoSheet from './_components/song-info-sheet.svelte';

	let { data } = $props();

	let song = $derived(data.song!);
	let metadata = $derived(data.metadata!);
	let streamLinks = $derived(song.streamLinks.map((x) => resolvePlatform(x)));

	let artImg = $state<HTMLImageElement>();

	onMount(async () => {
		if (!data.song) {
			window.location.href = '/';
		}

		if (!artImg) return;
		const mainColor = await dominantColor(artImg, 1);
		const quadColors = await quadrantColors(artImg, 1);
		const [topLeft, topRight, bottomLeft, bottomRight] = quadColors.map((c) => c[0] + '23');
		const accent = `hsl(${hexToHue(mainColor)}, 30%, 65%)`;
		const style = `--tl: ${topLeft}; --tr: ${topRight}; --bl: ${bottomLeft}; --br: ${bottomRight}; --color-primary: ${accent}; --color-primary-hover: ${accent};`;
		document.body.setAttribute('style', style);
	});

	onDestroy(() => {
		document.body.removeAttribute('style');
	});

	// Keep the OS media controls in sync when navigating between releases,
	// where the page component is reused instead of remounted.
	$effect(() => {
		if (!song) return;
		if (!('mediaSession' in navigator) || !navigator.mediaSession) return;

		navigator.mediaSession.metadata = new MediaMetadata({
			title: song.title,
			artist: joinList(song.artists),
			artwork: [
				{
					src: song.artUrl,
					type: 'image/png'
				}
			]
		});
	});
</script>

<svelte:head>
	<title>{metadata.title} | Elluzion</title>
	<meta name="description" content={metadata.description} />
	<meta property="og:title" content={metadata.title} />
	<meta property="og:type" content="music:song" />
	<meta property="og:url" content={page.url.pathname} />
	<meta property="og:image" content={metadata.image} />
</svelte:head>

{#if song}
	<!-- Head -->
	<div class="flex flex-col items-center gap-4 py-4 pb-4">
		<div class="mb-8 flex aspect-square max-h-100 w-full max-w-100 flex-col items-center justify-center gap-8">
			<div class="relative mt-16 w-1/2">
				<img
					bind:this={artImg}
					src={song.artUrl}
					alt={song.title}
					class="relative w-full rounded-3xl"
					crossorigin="anonymous"
				/>
			</div>
			<div class="flex flex-col items-center gap-1 *:text-center">
				<h2>{song.title}</h2>
				<p class="font-medium">{joinList(song.artists)}</p>
			</div>
		</div>
		<!-- Player -->
		{#if song.fileUrl}
			<PlayerWidget background={'translucent'} fileUrl={song.fileUrl} />
		{/if}
		<!-- Links -->
		<div class="flex w-full flex-col gap-2">
			{#each streamLinks as link, i (link.id)}
				<Button
					variant="surface"
					style="color: {link.foregroundColor === 'light' ? 'var(--color-onBackground)' : link.color}"
					class="flex h-14! w-full items-center justify-center gap-2 bg-translucent-surface! font-medium"
					hoverAnim
					onclick={() => window.open(song.streamLinks[i], '_blank')}
				>
					<link.icon size={20} color={link.foregroundColor === 'light' ? 'currentColor' : link.color} />
					{link.name}
				</Button>
			{/each}
		</div>

		<SongInfoSheet {song} />
	</div>
{/if}

<style>
	:global(body) {
		&::before,
		&::after {
			content: '';
			position: fixed;
			inset: 0;
			z-index: -1;
			pointer-events: none;
		}

		&::before {
			background: linear-gradient(
				in oklab to right,
				var(--tl, var(--color-background)),
				var(--tr, var(--color-background))
			);
		}

		&::after {
			background: linear-gradient(
				in oklab to right,
				var(--bl, var(--color-background)),
				var(--br, var(--color-background))
			);
			-webkit-mask-image: linear-gradient(to bottom, transparent, black);
			mask-image: linear-gradient(to bottom, transparent, black);
		}
		background: linear-gradient(in oklab to right, var(--tl), var(--tr));
	}
</style>
