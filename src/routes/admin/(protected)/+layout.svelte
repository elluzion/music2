<script lang="ts">
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const links = [
		{ href: '/admin', label: 'Releases' },
		{ href: '/admin/releases/new', label: 'New', ariaLabel: 'New release' },
		{ href: '/admin/settings', label: 'Settings' }
	];

	function isActive(href: string) {
		const path = page.url.pathname;
		if (href === '/admin') return path === '/admin' || /^\/admin\/releases\/\d+$/.test(path);
		return path === href || path.startsWith(`${href}/`);
	}
</script>

<nav class="flex flex-wrap items-center gap-1.5" aria-label="Admin">
	{#each links as link (link.href)}
		<a
			href={link.href}
			aria-label={link.ariaLabel}
			class="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none {isActive(
				link.href
			)
				? 'bg-surface text-onSurface'
				: 'text-onSurface/75 hover:bg-surface/60 hover:text-onSurface'}"
			aria-current={isActive(link.href) ? 'page' : undefined}
		>
			{link.label}
		</a>
	{/each}
	<form method="POST" action="/admin/logout" class="ml-auto">
		<button
			type="submit"
			class="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 text-sm font-medium text-onSurface/75 transition-colors hover:bg-surface/60 hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
		>
			Log out
		</button>
	</form>
</nav>

{@render children()}
