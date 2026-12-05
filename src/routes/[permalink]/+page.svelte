<script lang="ts">
	import Button from '#components/common/button.svelte';
	import { resolvePlatform } from '#lib/data/platforms.js';
	import { dominantColor, hexToHue } from '#lib/helpers/colors.js';
	import { formatDate } from '#lib/helpers/date.js';
	import { player } from '#lib/state/player.svelte.js';
	import { theme } from '#lib/state/theme.svelte.js';
	import { IconDownload, IconPlayerPause, IconPlayerPlay } from '@tabler/icons-svelte';
	import { page } from '$app/state';
	import { onDestroy } from 'svelte';

	let { data } = $props();

	let song = $derived(data.song!);
	let metadata = $derived(data.metadata!);
	let streamLinks = $derived(song.streamLinks.map((x) => resolvePlatform(x)));

	let artImg = $state<HTMLImageElement>();

	let isCurrentTrack = $derived(player.track?.id === song?.id);
	let isPlaying = $derived(isCurrentTrack && player.isPlaying);

	// The layout keeps the player mounted, so a different release simply swaps
	// the source. Re-opening the current release leaves playback alone.
	$effect(() => {
		if (song?.fileUrl) player.setSong(song);
	});

	// Tint the page and the player from the artwork. The player stores the hue
	// itself so it keeps the album colour on other pages.
	$effect(() => {
		const image = artImg;
		const currentSong = song;
		if (!image || !currentSong) return;

		let cancelled = false;

		dominantColor(image, 1)
			.then((color) => {
				if (cancelled) return;

				const hue = hexToHue(color);
				const accent = `hsl(${hue} 50% 60%)`;

				document.body.style.setProperty('--color-primary', accent);
				document.body.style.setProperty('--color-primary-hover', accent);
				player.setHue(currentSong.id, hue);
			})
			.catch(() => {
				// The artwork may not be CORS-readable; leave the page unthemed.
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

	function togglePlay() {
		if (!song.fileUrl) return;

		player.setSong(song);
		player.togglePlay();
	}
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
	<div class="flex flex-col gap-6 pt-4">
		<!-- Head -->
		<div class="flex flex-col items-center gap-1">
			<div class="mt-12 mb-8 w-1/2 max-w-72">
				<img bind:this={artImg} src={song.artUrl} alt={song.title} class="w-full rounded-3xl" crossorigin="anonymous" />
			</div>

			<h2 class="py-0 text-center">{song.title}</h2>
			<span class="block text-center text-lg font-medium text-secondary">{song.artists.join(', ')}</span>

			<!-- Metadata -->
			<div class="mt-6 flex w-full flex-wrap items-center gap-2">
				{#if song.fileUrl}
					<Button
						variant="primary"
						rounded
						class="flex h-10! items-center justify-center gap-2 px-3!"
						hoverAnim
						onclick={togglePlay}
					>
						{#if isPlaying}
							<IconPlayerPause size={16} />
							Pause
						{:else}
							<IconPlayerPlay size={16} />
							Play
						{/if}
					</Button>
				{/if}

				{#if song.downloadLinks.length > 0}
					<Button
						variant="primary"
						rounded
						class="flex h-10! items-center justify-center gap-2 px-3!"
						hoverAnim
						onclick={() => window.open(song.downloadLinks[0].url, '_blank')}
					>
						<IconDownload size={16} />
						Download
					</Button>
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
	</div>
{/if}

<style lang="postcss">
	@reference '../../app.css';

	.meta-chip {
		@apply flex h-10 items-center gap-1.5 rounded-full bg-surface px-3 text-sm font-medium whitespace-nowrap text-secondary;
	}
</style>
