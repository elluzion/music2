<script lang="ts">
	import ThemeToggle from '#components/theme-toggle.svelte';
	import type { Snippet } from 'svelte';
	import '../../app.css';

	let { children }: { children: Snippet } = $props();
</script>

<svelte:head>
	<meta name="robots" content="noindex, nofollow" />
	<title>Admin | Elluzion</title>
</svelte:head>

<div class="min-h-dvh bg-background text-onBackground">
	<div class="mx-auto flex min-h-dvh w-full max-w-3xl flex-col gap-4 px-4 py-6">
		<header class="flex items-center justify-between gap-4">
			<a href="/admin" class="font-mono text-xs font-bold tracking-wide text-secondary uppercase">Elluzion admin</a>
			<div class="flex items-center gap-3">
				<a href="/" class="text-sm text-secondary underline-offset-2 hover:underline">View site</a>
				<ThemeToggle />
			</div>
		</header>
		<main class="flex flex-col gap-4">
			{@render children()}
		</main>
	</div>
</div>
