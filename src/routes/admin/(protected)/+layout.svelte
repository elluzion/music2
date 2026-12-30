<script lang="ts">
	import { page } from '$app/state';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const links = [
		{ href: '/admin', label: 'Releases' },
		{ href: '/admin/releases/new', label: 'New release' },
		{ href: '/admin/settings', label: 'Site settings' }
	];

	function isActive(href: string) {
		const path = page.url.pathname;
		if (href === '/admin') return path === '/admin' || /^\/admin\/releases\/\d+$/.test(path);
		return path === href || path.startsWith(`${href}/`);
	}
</script>

<nav class="flex flex-wrap items-center gap-2" aria-label="Admin">
	{#each links as link (link.href)}
		<a
			href={link.href}
			class="rounded-lg px-3 py-2 font-mono text-xs font-bold uppercase transition-colors {isActive(link.href)
				? 'bg-primary text-onPrimary'
				: 'bg-surface text-secondary hover:text-onSurface'}"
			aria-current={isActive(link.href) ? 'page' : undefined}
		>
			{link.label}
		</a>
	{/each}
	<form method="POST" action="/admin/logout" class="ml-auto">
		<button
			type="submit"
			class="cursor-pointer rounded-lg bg-surface px-3 py-2 font-mono text-xs font-bold text-secondary uppercase hover:text-onSurface"
		>
			Log out
		</button>
	</form>
</nav>

{@render children()}
