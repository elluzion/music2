<script lang="ts">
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
</script>

<div class="flex flex-wrap items-end justify-between gap-3">
	<div>
		<h1 class="text-3xl!">Releases</h1>
		<p>{data.releases.length} total</p>
	</div>
	<a
		href="/admin/releases/new"
		class="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-onPrimary transition-[filter] hover:brightness-110"
	>
		New release
	</a>
</div>

{#if data.deleted}
	<p class="rounded-xl bg-surface p-3 text-sm" role="status">Release deleted.</p>
{/if}

<div class="flex flex-wrap gap-2">
	<input
		type="search"
		bind:value={query}
		placeholder="Search title, permalink, artist…"
		aria-label="Search releases"
		class="min-h-11 min-w-0 flex-1 rounded-lg bg-surface px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
	/>
	<select
		bind:value={statusFilter}
		aria-label="Filter by status"
		class="min-h-11 rounded-lg bg-surface px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
	>
		<option value="all">All statuses</option>
		<option value="published">Published</option>
		<option value="scheduled">Scheduled</option>
	</select>
</div>

{#if filtered.length === 0}
	<p class="rounded-2xl bg-surface p-4 text-sm">No releases match.</p>
{:else}
	<ul class="flex flex-col gap-2">
		{#each filtered as release (release.id)}
			<li>
				<a
					href="/admin/releases/{release.id}"
					class="flex items-center gap-3 rounded-2xl bg-surface p-3 transition-colors hover:bg-surfaceVariant"
				>
					<img
						src={release.artUrl}
						alt=""
						class="h-14 w-14 shrink-0 rounded-lg bg-surfaceVariant object-cover"
						loading="lazy"
					/>
					<span class="flex min-w-0 flex-1 flex-col gap-0.5">
						<span class="truncate font-medium text-onSurface">{release.title}</span>
						<span class="truncate font-mono text-xs text-secondary">/{release.permalink} · {release.releaseDate}</span>
					</span>
					<span
						class="shrink-0 rounded-full px-2.5 py-1 font-mono text-xs font-bold uppercase {release.status ===
						'published'
							? 'bg-primary/15 text-primary'
							: 'bg-secondary/20 text-secondary'}"
					>
						{release.status}
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/if}
