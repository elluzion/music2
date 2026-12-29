<script lang="ts">
	import { formatDuration } from '#lib/helpers/date.js';
	import { player } from '#lib/state/player.svelte.js';
	import { goto } from '$app/navigation';
	import IconChevronDown from '@tabler/icons-svelte/icons/chevron-down';
	import IconPlayerPause from '@tabler/icons-svelte/icons/player-pause';
	import IconPlayerPlay from '@tabler/icons-svelte/icons/player-play';
	import IconX from '@tabler/icons-svelte/icons/x';
	import { fly } from 'svelte/transition';
	import Slider from './common/slider.svelte';

	let audio = $state<HTMLAudioElement>();

	let fadeTimer: ReturnType<typeof setInterval> | undefined;

	/** Ramp the volume to `target`, then run `done`. A newer fade cancels the old one. */
	function fade(target: number, done?: () => void) {
		if (!audio) return;
		clearInterval(fadeTimer);

		const from = audio.volume;
		const started = performance.now();

		fadeTimer = setInterval(() => {
			if (!audio) return clearInterval(fadeTimer);

			const t = Math.min(1, (performance.now() - started) / 300);
			audio.volume = from + (target - from) * t * t * (3 - 2 * t);
			if (t < 1) return;

			clearInterval(fadeTimer);
			done?.();
		}, 16);
	}

	/** Let the song fade out before the player leaves the screen. */
	function closePlayer() {
		if (!audio || audio.paused) {
			player.close();
			return;
		}

		fade(0, () => {
			audio?.pause();
			player.close();
		});
	}

	/**
	 * Share of the song already played, used to darken the mini player's
	 * background up to the playhead. The expanded view has a real seekbar.
	 */
	let progress = $derived(player.duration > 0 ? Math.min(1, player.currentTime / player.duration) : 0);

	// Load the new source whenever the current release changes.
	$effect(() => {
		const url = player.track?.fileUrl;
		if (!audio || !url) return;

		audio.load();
		player.currentTime = 0;
		player.duration = 0;
	});

	// The state is the single source of truth for the transport; the audio
	// element follows it, fading in on start and out on stop.
	$effect(() => {
		if (!audio || !player.track) return;

		if (player.isPlaying) {
			if (audio.paused) audio.volume = 0;
			audio.play().catch(() => (player.isPlaying = false));
			fade(1);
		} else if (!audio.paused) {
			fade(0, () => audio?.pause());
		}
	});

	// The OS media controls describe the loaded track, not the page beneath,
	// so they only change when the player actually takes a new release.
	$effect(() => {
		const track = player.track;
		if (typeof navigator === 'undefined') return;
		if (!('mediaSession' in navigator) || !navigator.mediaSession) return;

		if (!track) {
			navigator.mediaSession.metadata = null;
			return;
		}

		navigator.mediaSession.metadata = new MediaMetadata({
			title: track.title,
			artist: track.artists,
			artwork: [{ src: track.artUrl, type: 'image/png' }]
		});
	});

	// Follow the playhead every frame so the slider glides instead of stepping
	// four times a second with `timeupdate`.
	$effect(() => {
		if (!audio || !player.isPlaying) return;

		let frame = 0;
		const tick = () => {
			player.currentTime = audio?.currentTime ?? 0;
			frame = requestAnimationFrame(tick);
		};

		frame = requestAnimationFrame(tick);
		return () => cancelAnimationFrame(frame);
	});

	// Keep the footer clear of the player while it is on screen.
	$effect(() => {
		if (typeof document === 'undefined') return;

		document.body.classList.toggle('has-player', !!player.track);
		return () => document.body.classList.remove('has-player');
	});

	function updateTimings() {
		if (!audio) return;

		player.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
		player.currentTime = audio.currentTime;
	}

	function seek(seconds: number) {
		if (!audio) return;

		audio.currentTime = seconds;
		player.currentTime = seconds;
	}
</script>

{#if player.track}
	<div class="player-dock" in:fly={{ y: 24, duration: 320 }} out:fly={{ y: 24, duration: 200 }}>
		<!-- <div class="player-scrim" aria-hidden="true"></div> -->
		<div class="player-card" class:expanded={player.isExpanded} style="--player-hue: {player.hue ?? 348}">
			<span class="mini-progress" class:is-hidden={player.isExpanded} style="--progress: {progress}" aria-hidden="true"
			></span>

			<!-- Collapsed -->
			<div class="mini" class:is-hidden={player.isExpanded} inert={player.isExpanded} aria-hidden={player.isExpanded}>
				<button
					type="button"
					class="absolute inset-0 z-0 rounded-[20px] focus-visible:ring-2 focus-visible:ring-onPrimary/60 focus-visible:outline-none"
					aria-label="Expand player"
					aria-expanded={player.isExpanded}
					onclick={() => (player.isExpanded = true)}
				></button>

				<div class="pointer-events-none relative z-10 flex w-full items-center gap-3">
					<div class="relative shrink-0">
						<img src={player.track.artUrl} alt="" class="h-12 w-12 rounded-xl object-cover" />
						<button
							type="button"
							class="mini-play pointer-events-auto"
							aria-label={player.isPlaying ? 'Pause' : 'Play'}
							onclick={() => player.togglePlay()}
						>
							{#if player.isPlaying}
								<IconPlayerPause size={16} />
							{:else}
								<IconPlayerPlay size={16} />
							{/if}
						</button>
					</div>

					<div class="min-w-0 flex-1">
						<span class="block truncate font-display text-base leading-tight font-medium text-onPrimary">
							{player.track.title}
						</span>
						<span class="block truncate text-[13px] font-medium text-onPrimary/70">
							{player.track.artists}
						</span>
					</div>

					<span class="time">
						{formatDuration(Math.round(player.currentTime))} / {formatDuration(Math.round(player.duration))}
					</span>

					<button type="button" class="icon-button pointer-events-auto" aria-label="Close player" onclick={closePlayer}>
						<IconX size={20} />
					</button>
				</div>
			</div>

			<!-- Expanded -->
			<div
				class="full"
				class:is-visible={player.isExpanded}
				inert={!player.isExpanded}
				aria-hidden={!player.isExpanded}
			>
				<div class="flex w-full items-center gap-3">
					<!-- svelte-ignore a11y_click_events_have_key_events -->
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<img
						src={player.track.artUrl}
						alt=""
						onclick={() =>
							player.track?.linkTo && window.location.pathname != player.track.linkTo && goto(player.track.linkTo)}
						class="h-24 w-24 shrink-0 cursor-pointer rounded-3xl object-cover"
					/>

					<div class="min-w-0 flex-1">
						<span class="block truncate font-display text-lg leading-tight font-medium text-onPrimary">
							{player.track.title}
						</span>
						<span class="block truncate text-sm font-medium text-onPrimary/70">
							{player.track.artists}
						</span>
					</div>

					<button
						type="button"
						class="icon-button"
						aria-label="Collapse player"
						onclick={() => (player.isExpanded = false)}
					>
						<IconChevronDown size={20} />
					</button>
				</div>

				<div class="flex w-full items-center gap-3">
					<button
						type="button"
						class="play-button"
						aria-label={player.isPlaying ? 'Pause' : 'Play'}
						onclick={() => player.togglePlay()}
					>
						{#if player.isPlaying}
							<IconPlayerPause size={20} />
						{:else}
							<IconPlayerPlay size={20} />
						{/if}
					</button>

					<span class="time">{formatDuration(Math.round(player.currentTime))}</span>

					{#if player.duration > 0}
						<Slider
							class="grow"
							tone="onPrimary"
							min={0}
							max={player.duration}
							step={0.01}
							defaultValue={[0]}
							onchange={seek}
							bind:value={player.currentTime}
						/>
					{:else}
						<span class="h-1 grow rounded-full bg-onPrimary/30"></span>
					{/if}

					<span class="time">{formatDuration(Math.round(player.duration))}</span>

					<button type="button" class="icon-button" aria-label="Close player" onclick={closePlayer}>
						<IconX size={20} />
					</button>
				</div>
			</div>
		</div>
	</div>

	<audio
		bind:this={audio}
		src={player.track.fileUrl}
		preload="metadata"
		class="hidden"
		onloadedmetadata={updateTimings}
		ondurationchange={updateTimings}
		onplay={() => (player.isPlaying = true)}
		onpause={() => (player.isPlaying = false)}
		onended={() => {
			player.isPlaying = false;
			player.currentTime = 0;
			if (audio) audio.currentTime = 0;
		}}
	></audio>
{/if}

<style lang="postcss">
	@reference '../../app.css';

	.player-dock {
		@apply pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center p-4 pt-0;
		view-transition-name: player;
	}

	.player-card {
		@apply pointer-events-auto relative h-16 w-full max-w-150 overflow-hidden rounded-[20px] p-2 text-onPrimary shadow-xl shadow-secondary/15 backdrop-brightness-100;

		background-color: hsl(var(--player-hue) 46% 64%);
		transition:
			height 320ms cubic-bezier(0.4, 0, 0.2, 1),
			border-radius 320ms cubic-bezier(0.4, 0, 0.2, 1),
			background-color 500ms ease;
	}

	:global(html.dark) .player-card {
		@apply shadow-black/50;
	}

	.player-card.expanded {
		@apply h-44 rounded-[28px];
	}

	/* Fill the mini player's background up to the playhead, since the collapsed
	   card has no seekbar of its own. Scaling keeps it off the layout path. */
	.mini-progress {
		@apply pointer-events-none absolute inset-0 origin-left transition-opacity duration-200;

		background-color: hsl(var(--player-hue) 40% 58%);
		transform: scaleX(var(--progress, 0));
	}

	.mini-progress.is-hidden {
		@apply opacity-0;
	}

	.mini {
		@apply relative flex h-12 items-center transition-[opacity,translate] duration-200;
	}

	.mini.is-hidden {
		@apply pointer-events-none -translate-y-2 opacity-0;
	}

	.full {
		@apply pointer-events-none absolute inset-0 flex translate-y-2 flex-col justify-between p-2 opacity-0 transition-[opacity,translate] duration-200;
	}

	.full.is-visible {
		@apply pointer-events-auto translate-y-0 opacity-100 delay-100;
	}

	.mini-play {
		@apply absolute inset-0 m-auto flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-surface shadow-md;
		@apply transition-transform duration-200 ease-out hover:scale-105 active:scale-95;

		color: hsl(var(--player-hue) 46% 64%);
	}

	.play-button {
		@apply flex h-14 w-14 shrink-0 cursor-pointer items-center justify-center rounded-full bg-surface;
		@apply transition-transform duration-200 ease-out hover:scale-105 active:scale-95;

		color: hsl(var(--player-hue) 46% 64%);
	}

	:global(html.dark) .mini-play,
	:global(html.dark) .play-button {
		color: hsl(var(--player-hue) 46% 64%);
	}

	.icon-button {
		@apply flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-onPrimary/80;
		@apply transition-colors duration-200 hover:bg-onPrimary/10 hover:text-onPrimary;
	}

	.time {
		@apply w-max shrink-0 text-center font-mono text-xs font-bold text-onPrimary/80 tabular-nums;
	}
</style>
