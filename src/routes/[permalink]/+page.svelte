<script lang="ts">
	import Button from '#components/common/button.svelte';
	import { resolvePlatform } from '#lib/data/platforms.js';
	import { dominantColor, hexToHue } from '#lib/helpers/colors.js';
	import { formatDate } from '#lib/helpers/date.js';
	import { SITE_URL } from '#lib/helpers/site.js';
	import { player } from '#lib/state/player.svelte.js';
	import { theme } from '#lib/state/theme.svelte.js';
	import { page } from '$app/state';
	import IconPlayerPause from '@tabler/icons-svelte/icons/player-pause';
	import IconPlayerPlay from '@tabler/icons-svelte/icons/player-play';
	import { onDestroy } from 'svelte';
	import DownloadButton from './_components/download-button.svelte';

	let { data } = $props();

	let song = $derived(data.song!);
	let metadata = $derived(data.metadata!);
	let streamLinks = $derived(song.streamLinks.map((x) => resolvePlatform(x)));

	let artImg = $state<HTMLImageElement>();

	let isCurrentTrack = $derived(player.track?.id === song?.id);
	let isPlaying = $derived(isCurrentTrack && player.isPlaying);
	let artworkHue = $state<{ id: number; hue: number } | null>(null);

	let isReady = $state(false);

	$effect(() => {
		const image = artImg;
		const currentSong = song;
		if (!image || !currentSong) return;

		let cancelled = false;

		// Drop the previous song's accent while the new artwork is analysed, so
		// a failed read cannot leave the page tinted by the song before.
		document.body.style.removeProperty('--color-primary');
		document.body.style.removeProperty('--color-primary-hover');

		dominantColor(image, 1)
			.then((color) => {
				if (cancelled) return;

				const hue = hexToHue(color);
				const accent = `hsl(${hue} 46% 70%)`;

				document.body.style.setProperty('--color-primary', accent);
				document.body.style.setProperty('--color-primary-hover', accent);
				artworkHue = { id: currentSong.id, hue };
			})
			.catch(() => {
				// The artwork may not be CORS-readable; leave the page unthemed.
			})
			.finally(() => {
				// Reveal the page even if the artwork could not be read.
				if (cancelled) return;
				isReady = true;
			});

		return () => {
			cancelled = true;
		};
	});

	onDestroy(() => {
		if (typeof document === 'undefined') return;
		document.body.style.removeProperty('--color-primary');
		document.body.style.removeProperty('--color-primary-hover');
	});

	function togglePlay() {
		if (!song.fileUrl) return;
		player.setSong(song);
		player.togglePlay();
		if (artworkHue) {
			player.setHue(song.id, artworkHue.hue);
		}
	}
</script>

<svelte:head>
	<title>{metadata.title} | Elluzion</title>
	<meta name="description" content={metadata.description} />
	<meta property="og:title" content={metadata.title} />
	<meta property="og:type" content="music:song" />
	<meta property="og:url" content="{SITE_URL}{page.url.pathname}" />
	<meta property="og:image" content={metadata.image} />
	<meta property="og:site_name" content="Elluzion" />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={metadata.title} />
	<meta name="twitter:description" content={metadata.description} />
	<meta name="twitter:image" content={metadata.image} />
</svelte:head>

{#if song}
	<span
		class="page-gradient fixed inset-0 z-[-1] h-3/4 w-full bg-linear-to-b from-primary to-background opacity-[0.07] select-none"
	></span>
	<div
		class="page-content flex flex-col transition-opacity duration-300"
		class:opacity-0={!isReady}
		aria-hidden={!isReady}
	>
		<!-- Head -->
		<div class="mb-4 flex flex-col items-center gap-4">
			<div class="flex w-full items-center gap-4 md:gap-8">
				<img
					bind:this={artImg}
					src={song.artUrl}
					alt={song.title}
					class="h-24 w-24 rounded-3xl md:h-28 md:w-28"
					crossorigin="anonymous"
				/>
				<div class="w-full">
					<h3 class="m-0 pt-0! pb-0! md:pb-2!">{song.title}</h3>
					<span class="block text-lg font-medium text-secondary">{song.artists.join(', ')}</span>
				</div>
			</div>

			<!-- Metadata -->
			<div class="flex w-full flex-wrap items-center gap-2">
				{#if song.fileUrl}
					<Button
						variant="primary"
						rounded
						size="icon"
						hoverAnim
						aria-label={isPlaying ? 'Pause' : 'Play'}
						onclick={togglePlay}
					>
						{#if isPlaying}
							<IconPlayerPause size={16} />
						{:else}
							<IconPlayerPlay size={16} />
						{/if}
					</Button>
				{/if}

				{#if song.downloadLinks.length > 0}
					{#key song.id}
						<DownloadButton links={song.downloadLinks} />
					{/key}
				{/if}

				<span class="meta-chip">📅 {formatDate(song.releaseDate)}</span>

				{#if song.tempo}
					<span class="meta-chip">🚶 {song.tempo}BPM</span>
				{/if}

				{#if song.key}
					<span class="meta-chip">🎹 {song.key}</span>
				{/if}

				{#if song.genre}
					<span class="meta-chip">✨ {song.genre}</span>
				{/if}

				<span class="meta-chip">💿 {song.label ?? 'Self-released'}</span>
			</div>
		</div>

		<!-- Links -->
		<div class="flex w-full flex-col gap-2">
			{#each streamLinks as link, i (link.id)}
				{@const color =
					(link.color == '#ffffff' && !theme.isDark) || (link.color == '#000000' && theme.isDark)
						? 'currentColor'
						: link.color}
				<a
					href={song.streamLinks[i]}
					target="_blank"
					rel="noreferrer"
					style="color: {color}"
					class="flex h-14 w-full items-center justify-center gap-2 rounded-lg bg-surface px-4 py-2 font-medium transition hover:brightness-110"
				>
					<link.icon size={20} {color} />
					{link.name}
				</a>
			{/each}
		</div>
	</div>
{/if}

<noscript>
	<style>
		.page-content {
			visibility: visible !important;
			opacity: 1 !important;
		}
		.page-gradient {
			visibility: visible !important;
		}
	</style>
</noscript>

<style lang="postcss">
	@reference '../../app.css';

	.meta-chip {
		@apply flex h-10 items-center gap-1.5 rounded-full bg-surface px-3 text-sm font-medium whitespace-nowrap text-secondary;
	}
</style>
