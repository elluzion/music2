<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import Button from '#components/common/button.svelte';
	import type { AdminDownloadValues, ReleaseFormValues } from '#types/admin.js';
	import { onDestroy, untrack } from 'svelte';

	interface Props {
		mode: 'create' | 'edit';
		values: ReleaseFormValues;
		errors?: Record<string, string>;
		warnings?: string[];
		nextId?: number;
		existingAudioUrl?: string | null;
	}

	let { mode, values, errors = {}, warnings = [], nextId, existingAudioUrl = null }: Props = $props();

	const initial = untrack(() => values);
	const initialAudioUrl = untrack(() => existingAudioUrl);

	let title = $state(initial.title);
	let permalink = $state(initial.permalink);
	let genre = $state(initial.genre);
	let releaseDate = $state(initial.releaseDate);
	let label = $state(initial.label);
	let tempo = $state(initial.tempo);
	let key = $state(initial.key);
	let artUrl = $state(initial.artUrl);
	let type = $state(initial.type);
	let artists = $state<string[]>([...initial.artists]);
	let hiddenBeforeRelease = $state(initial.hiddenBeforeRelease);
	let streamLinks = $state(initial.streamLinks);
	let downloads = $state<AdminDownloadValues[]>(initial.downloads.map((download) => ({ ...download })));

	let artFailed = $state(false);
	let audioPreviewUrl = $state<string | undefined>(initialAudioUrl ?? undefined);
	let audioObjectUrl: string | undefined;

	let seedUrl = $state('');
	let finding = $state(false);
	let findError = $state('');
	let findInfo = $state('');
	let findWarnings = $state<string[]>([]);
	let submitting = $state(false);

	const initialSnapshot = JSON.stringify({
		title: initial.title,
		permalink: initial.permalink,
		genre: initial.genre,
		releaseDate: initial.releaseDate,
		label: initial.label,
		tempo: initial.tempo,
		key: initial.key,
		artUrl: initial.artUrl,
		type: initial.type,
		artists: initial.artists,
		hiddenBeforeRelease: initial.hiddenBeforeRelease,
		streamLinks: initial.streamLinks,
		downloads: initial.downloads
	});

	let dirty = $derived(
		JSON.stringify({
			title,
			permalink,
			genre,
			releaseDate,
			label,
			tempo,
			key,
			artUrl,
			type,
			artists,
			hiddenBeforeRelease,
			streamLinks,
			downloads
		}) !== initialSnapshot
	);

	beforeNavigate(({ cancel }) => {
		if (!dirty || submitting) return;
		if (!confirm('Discard unsaved changes?')) cancel();
	});

	$effect(() => {
		if (!dirty) return;
		const handler = (event: BeforeUnloadEvent) => {
			if (submitting) return;
			event.preventDefault();
			event.returnValue = '';
		};
		window.addEventListener('beforeunload', handler);
		return () => window.removeEventListener('beforeunload', handler);
	});

	const inputClass =
		'min-h-11 rounded-lg bg-surfaceVariant px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60';

	onDestroy(() => {
		if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
	});

	function addArtist() {
		artists.push('');
	}

	function removeArtist(index: number) {
		if (artists.length <= 1) return;
		artists.splice(index, 1);
	}

	function moveArtist(index: number, delta: number) {
		const target = index + delta;
		if (target < 0 || target >= artists.length) return;
		const [moved] = artists.splice(index, 1);
		artists.splice(target, 0, moved);
	}

	function addDownload() {
		downloads.push({ url: '', edit: '', format: 'mp3' });
	}

	function removeDownload(index: number) {
		downloads.splice(index, 1);
	}

	function onAudioChange(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (audioObjectUrl) URL.revokeObjectURL(audioObjectUrl);
		audioObjectUrl = undefined;
		if (file) {
			audioObjectUrl = URL.createObjectURL(file);
			audioPreviewUrl = audioObjectUrl;
		}
	}

	async function findLinks() {
		findError = '';
		findInfo = '';
		findWarnings = [];

		const seed = seedUrl.trim();
		const cleanArtists = artists.map((artist) => artist.trim()).filter(Boolean);
		if (!seed && (!title.trim() || cleanArtists.length === 0)) {
			findError = 'Enter a seed link, or a title and at least one artist.';
			return;
		}

		finding = true;
		try {
			const response = await fetch('/admin/api/find-links', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify(seed ? { url: seed } : { artists: cleanArtists, title: title.trim() })
			});
			const payload = await response.json().catch(() => ({}));
			if (!response.ok) {
				findError = typeof payload.message === 'string' ? payload.message : 'Could not find links.';
				return;
			}

			const existing = streamLinks
				.split(/\r?\n/)
				.map((line) => line.trim())
				.filter(Boolean);
			const seen = new Set(existing);
			let added = 0;
			for (const link of Array.isArray(payload.links) ? payload.links : []) {
				if (typeof link?.url === 'string' && !seen.has(link.url)) {
					seen.add(link.url);
					existing.push(link.url);
					added += 1;
				}
			}
			streamLinks = existing.join('\n');
			findWarnings = Array.isArray(payload.warnings) ? payload.warnings.map(String) : [];
			findInfo = added > 0 ? `Added ${added} link${added === 1 ? '' : 's'}.` : 'No new links found.';
		} catch {
			findError = 'Link discovery request failed.';
		} finally {
			finding = false;
		}
	}
</script>

{#snippet errorFor(name: string)}
	{#if errors[name]}
		<p class="text-xs font-medium text-primary" role="alert">{errors[name]}</p>
	{/if}
{/snippet}

<form method="POST" enctype="multipart/form-data" class="flex flex-col gap-4" onsubmit={() => (submitting = true)}>
	{#if errors._form}
		<p class="rounded-xl bg-surface p-3 text-onSurface ring-1 ring-primary/30" role="alert">{errors._form}</p>
	{/if}
	{#if warnings.length > 0}
		<ul class="flex flex-col gap-1 rounded-xl bg-surface p-3 ring-1 ring-primary/20">
			{#each warnings as warning (warning)}
				<li class="text-xs text-secondary">{warning}</li>
			{/each}
		</ul>
	{/if}

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Basics</h2>
		{#if nextId}
			<p class="text-xs">
				Release id <span class="font-mono font-bold text-onSurface">{nextId}</span> (assigned automatically)
			</p>
		{/if}

		<label class="flex flex-col gap-1">
			<span class="font-mono text-xs font-bold text-secondary uppercase">Title</span>
			<input name="title" bind:value={title} required class={inputClass} />
			{@render errorFor('title')}
		</label>

		<label class="flex flex-col gap-1">
			<span class="font-mono text-xs font-bold text-secondary uppercase">Permalink</span>
			<input
				name="permalink"
				bind:value={permalink}
				readonly={mode === 'edit'}
				placeholder="derived from title when left empty"
				class="{inputClass} {mode === 'edit' ? 'opacity-60' : ''}"
			/>
			<p class="text-xs">
				{mode === 'edit'
					? 'Permalinks cannot be changed after creation.'
					: 'Lowercase letters, digits and single hyphens. Leave empty to derive from the title.'}
			</p>
			{@render errorFor('permalink')}
		</label>

		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<label class="flex flex-col gap-1">
				<span class="font-mono text-xs font-bold text-secondary uppercase">Genre</span>
				<input name="genre" bind:value={genre} required class={inputClass} />
				{@render errorFor('genre')}
			</label>
			<label class="flex flex-col gap-1">
				<span class="font-mono text-xs font-bold text-secondary uppercase">Release date</span>
				<input name="releaseDate" type="date" bind:value={releaseDate} required class={inputClass} />
				{@render errorFor('releaseDate')}
			</label>
			<label class="flex flex-col gap-1">
				<span class="font-mono text-xs font-bold text-secondary uppercase">Label</span>
				<input name="label" bind:value={label} class={inputClass} />
			</label>
			<label class="flex flex-col gap-1">
				<span class="font-mono text-xs font-bold text-secondary uppercase">Type</span>
				<input name="type" bind:value={type} placeholder="Original, Remix, VIP…" class={inputClass} />
			</label>
			<label class="flex flex-col gap-1">
				<span class="font-mono text-xs font-bold text-secondary uppercase">Tempo (BPM)</span>
				<input name="tempo" type="number" min="0.01" step="0.01" bind:value={tempo} class={inputClass} />
				{@render errorFor('tempo')}
			</label>
			<label class="flex flex-col gap-1">
				<span class="font-mono text-xs font-bold text-secondary uppercase">Key</span>
				<input name="key" bind:value={key} placeholder="e.g. F# Minor" class={inputClass} />
			</label>
		</div>

		<label class="flex items-center gap-3 pt-1">
			<input
				type="checkbox"
				name="hiddenBeforeRelease"
				bind:checked={hiddenBeforeRelease}
				class="h-5 w-5 accent-primary"
			/>
			<span class="text-sm"> Hide before release date (schedules the release when the date is in the future) </span>
		</label>
	</section>

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Artwork</h2>
		<label class="flex flex-col gap-1">
			<span class="font-mono text-xs font-bold text-secondary uppercase">Artwork URL</span>
			<input
				name="artUrl"
				type="url"
				bind:value={artUrl}
				required
				placeholder="https://"
				class={inputClass}
				oninput={() => (artFailed = false)}
			/>
			{@render errorFor('artUrl')}
		</label>
		{#if artUrl && !artFailed}
			<img
				src={artUrl}
				alt="Artwork preview"
				class="aspect-square w-40 rounded-xl bg-surfaceVariant object-cover"
				onerror={() => (artFailed = true)}
			/>
		{/if}
	</section>

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Artists</h2>
		{#each artists as _artist, index (index)}
			<div class="flex items-center gap-2">
				<input
					name="artists"
					bind:value={artists[index]}
					required
					aria-label="Artist {index + 1}"
					class="{inputClass} min-w-0 flex-1"
				/>
				<button
					type="button"
					class="h-10 w-10 cursor-pointer rounded-lg bg-surfaceVariant text-onSurface disabled:opacity-40"
					disabled={index === 0}
					aria-label="Move artist up"
					onclick={() => moveArtist(index, -1)}
				>
					↑
				</button>
				<button
					type="button"
					class="h-10 w-10 cursor-pointer rounded-lg bg-surfaceVariant text-onSurface disabled:opacity-40"
					disabled={index === artists.length - 1}
					aria-label="Move artist down"
					onclick={() => moveArtist(index, 1)}
				>
					↓
				</button>
				<button
					type="button"
					class="h-10 w-10 cursor-pointer rounded-lg bg-surfaceVariant text-onSurface disabled:opacity-40"
					disabled={artists.length <= 1}
					aria-label="Remove artist"
					onclick={() => removeArtist(index)}
				>
					×
				</button>
			</div>
		{/each}
		{@render errorFor('artists')}
		<button
			type="button"
			class="h-10 w-max cursor-pointer rounded-lg bg-surfaceVariant px-3 text-sm font-medium text-onSurface"
			onclick={addArtist}
		>
			Add artist
		</button>
	</section>

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Preview audio</h2>
		{#if audioPreviewUrl}
			<audio controls src={audioPreviewUrl} class="w-full"></audio>
		{/if}
		<label class="flex flex-col gap-1">
			<span class="font-mono text-xs font-bold text-secondary uppercase">
				{mode === 'create' ? 'MP3 file' : 'Replace MP3 (optional)'}
			</span>
			<input
				type="file"
				name="audio"
				accept=".mp3,audio/mpeg"
				required={mode === 'create'}
				class="text-sm text-secondary file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surfaceVariant file:px-3 file:py-2 file:text-sm file:font-medium file:text-onSurface"
				onchange={onAudioChange}
			/>
			<p class="text-xs">Max 20 MB. Saved as /tracks/&lt;permalink&gt;.mp3.</p>
			{@render errorFor('audioUrl')}
		</label>
	</section>

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Streaming links</h2>

		<div class="flex flex-col gap-2 rounded-xl bg-surfaceVariant p-3">
			<p class="text-xs">
				Auto-find links from an existing SoundCloud/Spotify link, or from this release's title and artists.
			</p>
			<input
				type="url"
				bind:value={seedUrl}
				placeholder="Optional seed link (https://…)"
				aria-label="Seed link"
				class="min-h-11 rounded-lg bg-surface px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
			/>
			<div class="flex flex-wrap items-center gap-2">
				<button
					type="button"
					class="h-10 cursor-pointer rounded-lg bg-primary px-3 text-sm font-medium text-onPrimary disabled:opacity-60"
					disabled={finding}
					onclick={findLinks}
				>
					{finding ? 'Finding…' : 'Find links'}
				</button>
				{#if findInfo}<span class="text-xs text-secondary">{findInfo}</span>{/if}
				{#if findError}<span class="text-xs text-primary" role="alert">{findError}</span>{/if}
			</div>
			{#if findWarnings.length > 0}
				<ul class="flex flex-col gap-1">
					{#each findWarnings as warning (warning)}
						<li class="text-xs text-secondary">⚠ {warning}</li>
					{/each}
				</ul>
			{/if}
		</div>

		<label class="flex flex-col gap-1">
			<span class="font-mono text-xs font-bold text-secondary uppercase">Links (one per line)</span>
			<textarea name="streamLinks" bind:value={streamLinks} rows="5" class="{inputClass} font-mono text-xs"></textarea>
			{#each Object.entries(errors).filter(([key]) => key.startsWith('streamLinks.')) as [key, message] (key)}
				<p class="text-xs font-medium text-primary" role="alert">{message}</p>
			{/each}
		</label>
	</section>

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Downloads</h2>
		{#each downloads as _download, index (index)}
			<div class="flex flex-col gap-2 rounded-xl bg-surfaceVariant p-3">
				<input
					name="downloadUrl"
					type="url"
					placeholder="https://…"
					bind:value={downloads[index].url}
					aria-label="Download URL {index + 1}"
					class="min-h-11 rounded-lg bg-surface px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
				/>
				{@render errorFor(`downloads.${index}.url`)}
				<div class="flex flex-wrap items-center gap-2">
					<input
						name="downloadEdit"
						placeholder="Edit (e.g. Extended Mix)"
						bind:value={downloads[index].edit}
						aria-label="Download edit {index + 1}"
						class="min-h-11 min-w-0 flex-1 rounded-lg bg-surface px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
					/>
					<select
						name="downloadFormat"
						bind:value={downloads[index].format}
						aria-label="Download format {index + 1}"
						class="min-h-11 rounded-lg bg-surface px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
					>
						<option value="mp3">mp3</option>
						<option value="wav">wav</option>
					</select>
					<button
						type="button"
						class="h-10 w-10 cursor-pointer rounded-lg bg-surface text-onSurface"
						aria-label="Remove download"
						onclick={() => removeDownload(index)}
					>
						×
					</button>
				</div>
				{@render errorFor(`downloads.${index}.edit`)}
			</div>
		{/each}
		<button
			type="button"
			class="h-10 w-max cursor-pointer rounded-lg bg-surfaceVariant px-3 text-sm font-medium text-onSurface"
			onclick={addDownload}
		>
			Add download
		</button>
	</section>

	<div class="flex flex-wrap items-center gap-3">
		<Button type="submit" class="h-12">{mode === 'create' ? 'Create release' : 'Save changes'}</Button>
		<a href="/admin" class="text-sm text-secondary underline-offset-2 hover:underline">Cancel</a>
	</div>
</form>
