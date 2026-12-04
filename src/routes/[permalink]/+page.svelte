<script lang="ts">
	import Button from '#components/common/button.svelte';
	import PlayerWidget from '#components/player-widget.svelte';
	import { resolvePlatform } from '#lib/data/platforms.js';
	import { dominantColor, hexToHue } from '#lib/helpers/colors.js';
	import { theme } from '#lib/state/theme.svelte.js';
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
			return;
		}

		if (!artImg) return;

		try {
			let artColor = await dominantColor(artImg, 1);
			artColor = `hsl(${hexToHue(artColor)} 50% 60%)`;
			document.body.style.setProperty('--color-primary', artColor);
			document.body.style.setProperty('--color-primary-hover', artColor);
		} catch {
			// The artwork may not be CORS-readable; leave the page unthemed.
		}
	});

	onDestroy(() => {
		if (typeof document === 'undefined') return;

		document.body.style.removeProperty('--color-primary');
		document.body.style.removeProperty('--color-primary-hover');
	});

	// Keep the OS media controls in sync when navigating between releases,
	// where the page component is reused instead of remounted.
	$effect(() => {
		if (!song) return;
		if (!('mediaSession' in navigator) || !navigator.mediaSession) return;

		navigator.mediaSession.metadata = new MediaMetadata({
			title: song.title,
			artist: song.artists.join(', '),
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
				<p class="font-medium">{song.artists.join(', ')}</p>
			</div>
		</div>
		<!-- Player -->
		{#if song.fileUrl}
			<PlayerWidget fileUrl={song.fileUrl} />
		{/if}
		<!-- Links -->
		<div class="flex w-full flex-col gap-2">
			{#each streamLinks as link, i (link.id)}
				{@const color =
					(link.color == '#ffffff' && !theme.isDark) || (link.color == '#000000' && theme.isDark)
						? 'currentColor'
						: link.color}
				<Button
					variant="surface"
					style="color: {color}"
					class="flex h-14! w-full items-center justify-center gap-2 font-medium"
					hoverAnim
					onclick={() => window.open(song.streamLinks[i], '_blank')}
				>
					<link.icon size={20} {color} />
					{link.name}
				</Button>
			{/each}
		</div>

		<SongInfoSheet {song} />
	</div>
{/if}
