<script lang="ts">
	import BackButton from '#components/back-button.svelte';
	import PageLoader from '#components/page-loader.svelte';
	import Player from '#components/player.svelte';
	import Scrollbar from '#components/scrollbar.svelte';
	import ThemeToggle from '#components/theme-toggle.svelte';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import Lenis from 'lenis';
	import { onMount, type Snippet } from 'svelte';
	import '../app.css';

	let { children }: { children: Snippet } = $props();

	function isAdminPath(pathname: string | null | undefined) {
		return pathname === '/admin' || (pathname?.startsWith('/admin/') ?? false);
	}

	const isAdmin = $derived(isAdminPath(page.url.pathname));

	onNavigate((navigation) => {
		if (navigation.shallow || !document.startViewTransition) return;
		if (isAdminPath(page.url.pathname) || isAdminPath(navigation.to?.url.pathname)) return;

		const root = document.documentElement;
		const isBackNav = navigation.type === 'popstate' && navigation.delta !== undefined && navigation.delta < 0;

		// Browser chrome is hidden before either page is captured, so it is in
		// neither snapshot and cannot slide with the page.
		root.classList.add('is-transitioning', isBackNav ? 'back' : 'forward');
		const cleanup = () => root.classList.remove('is-transitioning', 'forward', 'back');

		return new Promise((resolve) => {
			document
				.startViewTransition(async () => {
					resolve();
					await navigation.complete;
				})
				.finished.then(cleanup, cleanup);
		});
	});

	let lenis: Lenis | null = null;

	$effect(() => {
		if (isAdmin) return;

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

		return () => {
			instance.destroy();
			if (lenis === instance) lenis = null;
		};
	});

	/** The first page stays covered until its fonts are ready. */
	let booted = $state(false);

	onMount(() => {
		const fonts = document.fonts?.ready ?? Promise.resolve();
		fonts.then(() => (booted = true));
	});

	let busy = $derived(!booted);

	const commitUrl = /^[0-9a-f]{7,40}$/.test(__APP_COMMIT__)
		? `https://github.com/elluzion/music2/commit/${__APP_COMMIT__}`
		: null;

	function scrollPage(top: number) {
		if (lenis) lenis.scrollTo(top, { immediate: true });
		else window.scrollTo({ top });
	}
</script>

{#if isAdmin}
	{@render children()}
{:else}
	{#if page.url.pathname !== '/'}
		<BackButton />
	{/if}
	<div class="page-wrapper">
		{@render children()}
		<footer class="site-footer">
			<p class="footer-text">
				<ThemeToggle />
				{#if commitUrl}
					<a
						class="underline-offset-2 hover:underline"
						href={commitUrl}
						target="_blank"
						rel="noreferrer"
						title="Version {__APP_VERSION__}, commit {__APP_COMMIT__}"
					>
						v{__APP_VERSION__} · {__APP_COMMIT__}
					</a>
				{:else}
					<span title="Version {__APP_VERSION__}">v{__APP_VERSION__} · {__APP_COMMIT__}</span>
				{/if}
				{#if page.url.pathname !== '/tools'}
					<span aria-hidden="true">•</span>
					<a class="underline-offset-2 hover:underline" href="/tools">tools &gt;&gt;</a>
				{/if}
			</p>
		</footer>
	</div>

	<Player />
	<PageLoader {busy} />
	<Scrollbar onscroll={scrollPage} />
{/if}

<style lang="postcss">
	@reference '../app.css';

	.page-wrapper {
		@apply flex min-h-dvh w-full flex-col px-4;
	}

	.site-footer {
		@apply mt-auto flex w-full items-center justify-center py-5;
	}

	:global(body.has-player) .site-footer {
		@apply mb-20;
	}

	.footer-text {
		@apply flex flex-wrap items-center justify-center gap-x-3 gap-y-2 font-mono text-xs font-bold text-secondary;
	}

	@media (min-width: 600px) {
		.page-wrapper {
			@apply mx-auto max-w-150 px-0;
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

	/* The button only exists on one side when entering or leaving the home page. */
	::view-transition-old(back-button):only-child {
		animation: 120ms cubic-bezier(0.4, 0, 1, 1) both back-button-out;
	}

	::view-transition-new(back-button):only-child {
		animation: 200ms cubic-bezier(0, 0, 0.2, 1) 90ms both back-button-in;
	}
</style>
