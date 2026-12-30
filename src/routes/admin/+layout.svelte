<script lang="ts">
	import ThemeToggle from '#components/theme-toggle.svelte';
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
	<title>Admin | Elluzion</title>
</svelte:head>

<div class="min-h-dvh bg-background text-onBackground">
	<div class="admin-shell mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-4">
		<header class="flex items-center justify-between gap-3">
			<a
				href="/admin"
				class="inline-flex min-h-11 items-center font-mono text-xs font-bold text-onSurface/75 transition-colors hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			>
				elluzion admin
			</a>
			<div class="flex items-center gap-2">
				<a
					href="/"
					class="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-onSurface/75 underline-offset-2 transition-colors hover:text-onSurface hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				>
					View site
				</a>
				<ThemeToggle />
			</div>
		</header>
		<main class="flex flex-col gap-4">
			{@render children()}
		</main>
	</div>
</div>

<style>
	.admin-shell {
		padding-top: max(1.25rem, env(safe-area-inset-top));
		padding-right: max(1rem, env(safe-area-inset-right));
		padding-bottom: max(1.5rem, env(safe-area-inset-bottom));
		padding-left: max(1rem, env(safe-area-inset-left));
	}
</style>
