<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/check';
	import IconSearch from '@tabler/icons-svelte/icons/search';
	import StatusBadge from '../_components/status-badge.svelte';
	import { fieldClass, headingClass, primaryLinkClass, secondaryButtonClass } from '../_lib/ui.js';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	let query = $state('');
	let statusFilter = $state<'all' | 'published' | 'scheduled'>('all');

	const filtered = $derived(
		data.releases.filter((release) => {
			if (statusFilter !== 'all' && release.status !== statusFilter) return false;
			const haystack = `${release.title} ${release.permalink} ${release.artists.join(' ')}`.toLowerCase();
			return haystack.includes(query.trim().toLowerCase());
		})
	);

	const countLabel = $derived.by(() => {
		const total = data.releases.length;
		if (filtered.length === total) return `${total} ${total === 1 ? 'release' : 'releases'}`;
		return `${filtered.length} of ${total} releases`;
	});

	function clearFilters() {
		query = '';
		statusFilter = 'all';
	}
</script>

<div class="flex flex-wrap items-end justify-between gap-3">
	<div class="flex flex-col gap-0.5">
		<h1 class={headingClass}>Releases</h1>
		<p class="text-sm text-onSurface/75" aria-live="polite">{countLabel}</p>
	</div>
	<a href="/admin/releases/new" class={primaryLinkClass}>New release</a>
</div>

{#if data.deleted}
	<p class="flex items-center gap-2 rounded-2xl bg-surface p-3 text-sm text-onSurface" role="status">
		<IconCheck size={16} class="shrink-0 text-onSurface/75" />
		Release deleted.
	</p>
{/if}

<div class="flex flex-col gap-2 sm:flex-row">
	<div class="relative flex-1">
		<IconSearch size={16} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-onSurface/55" />
		<input
			type="search"
			bind:value={query}
			placeholder="Search releases"
			aria-label="Search releases by title, permalink or artist"
			class="{fieldClass} pl-9!"
		/>
	</div>
	<select bind:value={statusFilter} aria-label="Filter by status" class="{fieldClass} sm:w-44">
		<option value="all">All statuses</option>
		<option value="published">Published</option>
		<option value="scheduled">Scheduled</option>
	</select>
</div>

{#if data.releases.length === 0}
	<p class="rounded-2xl bg-surface p-4 text-sm text-onSurface/75">
		No releases yet. Create the first release to publish it here.
	</p>
{:else if filtered.length === 0}
	<div class="flex flex-col items-start gap-3 rounded-2xl bg-surface p-4">
		<p class="text-sm text-onSurface/75">No releases match your filters.</p>
		<button type="button" class={secondaryButtonClass} onclick={clearFilters}>Clear filters</button>
	</div>
{:else}
	<ul class="flex flex-col gap-2">
		{#each filtered as release (release.id)}
			<li>
				<a
					href="/admin/releases/{release.id}"
					class="flex hover-scale items-center gap-3 rounded-2xl bg-surface p-3 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				>
					<img
						src={release.artUrl}
						alt=""
						class="aspect-square h-14 w-14 shrink-0 rounded-lg bg-surfaceVariant object-cover"
						loading="lazy"
					/>
					<span class="flex min-w-0 flex-1 flex-col gap-1">
						<span class="line-clamp-2 text-base leading-snug font-medium text-onSurface">
							{release.title}
						</span>
						<span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
							<span class="font-mono text-xs text-onSurface/75">{release.releaseDate}</span>
							<span class="hidden font-mono text-xs text-onSurface/75 sm:inline">
								/{release.permalink}
							</span>
							<StatusBadge status={release.status} />
						</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}
