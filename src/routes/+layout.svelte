<script lang="ts">
	import BackButton from '#components/back-button.svelte';
	import Player from '#components/player.svelte';
	import Scrollbar from '#components/scrollbar.svelte';
	import ThemeToggle from '#components/theme-toggle.svelte';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Lenis from 'lenis';
	import { onMount } from 'svelte';
	import '../app.css';

	onNavigate((navigation) => {
		if (!document.startViewTransition) return;

		return new Promise((resolve) => {
			document
				.startViewTransition(async () => {
					const isBackNav = navigation.type === 'popstate' && navigation.delta !== undefined && navigation.delta < 0;
					document.querySelector('html')?.classList.add(isBackNav ? 'back' : 'forward');

					resolve();
					await navigation.complete;
				})
				.finished.then(() => {
					document.querySelector('html')?.classList.remove('forward', 'back');
				});
		});
	});

	let lenis: Lenis | null = null;

	onMount(() => {
		// Lenis scroll
		const instance = new Lenis({
			duration: 0.6,
			easing: (x) => 1 - Math.pow(1 - x, 5)
		});
		lenis = instance;

		function raf(time: number) {
			instance.raf(time);
			requestAnimationFrame(raf);
		}

		requestAnimationFrame(raf);
	});

	function scrollPage(top: number) {
		if (lenis) lenis.scrollTo(top, { immediate: true });
		else window.scrollTo({ top });
	}
</script>

{#if page.url.pathname !== '/'}
	<BackButton />
{/if}
<div class="page-wrapper">
	<slot></slot>
	<footer class="site-footer">
		<p class="footer-text">
			<span>© {new Date().getFullYear()} &lt;elluzion/&gt;;</span>
			<ThemeToggle />
			{#if page.url.pathname !== '/tools'}
				<a class="underline-offset-2 hover:underline" href="/tools">tools &gt;&gt;</a>
			{/if}
		</p>
	</footer>
</div>

<Player />
<Scrollbar onscroll={scrollPage} />

<style lang="postcss">
	@reference '../app.css';

	.page-wrapper {
		@apply flex min-h-dvh w-full flex-col px-4;
	}

	.site-footer {
		@apply mt-auto flex w-full items-center justify-center py-5;
	}

	:global(body.has-player) .site-footer {
		@apply mb-40;
	}

	.footer-text {
		@apply flex flex-wrap items-center justify-center gap-x-3 gap-y-2 font-mono text-xs font-bold text-secondary;
	}

	@media (min-width: 600px) {
		.page-wrapper {
			@apply ml-[50vw] max-w-150 -translate-x-1/2 px-0;
		}
	}

	/*
		ANIMATION
	*/
	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}

	@keyframes fade-out {
		to {
			opacity: 0;
		}
	}

	@keyframes slide-from-right {
		from {
			transform: translateX(30px);
		}
	}

	@keyframes slide-to-left {
		to {
			transform: translateX(-30px);
		}
	}

	@keyframes slide-from-left {
		from {
			transform: translateX(-30px);
		}
	}

	@keyframes slide-to-right {
		to {
			transform: translateX(30px);
		}
	}

	:root.forward::view-transition-old(root) {
		animation:
			90ms cubic-bezier(0.4, 0, 1, 1) both fade-out,
			300ms cubic-bezier(0.4, 0, 0.2, 1) both slide-to-left;
	}

	:root.forward::view-transition-new(root) {
		animation:
			210ms cubic-bezier(0, 0, 0.2, 1) 90ms both fade-in,
			300ms cubic-bezier(0.4, 0, 0.2, 1) both slide-from-right;
	}

	:root.back::view-transition-old(root) {
		animation:
			90ms cubic-bezier(0.4, 0, 1, 1) both fade-out,
			300ms cubic-bezier(0.4, 0, 0.2, 1) both slide-to-right;
	}

	:root.back::view-transition-new(root) {
		animation:
			210ms cubic-bezier(0, 0, 0.2, 1) 90ms both fade-in,
			300ms cubic-bezier(0.4, 0, 0.2, 1) both slide-from-left;
	}

	@keyframes back-button-in {
		from {
			opacity: 0;
			transform: translateY(-4px);
		}
	}

	@keyframes back-button-out {
		to {
			opacity: 0;
			transform: translateY(-4px);
		}
	}

	::view-transition-group(back-button),
	::view-transition-old(back-button),
	::view-transition-new(back-button) {
		animation: none;
	}

	/* The player keeps its own layer; the page moves underneath it. */
	::view-transition-group(player),
	::view-transition-old(player),
	::view-transition-new(player) {
		animation: none;
	}

	/* Browser chrome stays put during a page transition: no slide, no fade, no morph. */
	::view-transition-group(page-scrollbar),
	::view-transition-old(page-scrollbar),
	::view-transition-new(page-scrollbar) {
		animation: none;
	}

	/* Only the new state is drawn, so the bar never shows two thumbs. */
	::view-transition-old(page-scrollbar) {
		opacity: 0;
	}

	/* The button only exists on one side when entering or leaving the home page. */
	::view-transition-old(back-button):only-child {
		animation: 120ms cubic-bezier(0.4, 0, 1, 1) both back-button-out;
	}

	::view-transition-new(back-button):only-child {
		animation: 200ms cubic-bezier(0, 0, 0.2, 1) 90ms both back-button-in;
	}
</style>
