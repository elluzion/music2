<script lang="ts">
	import { beforeNavigate } from '$app/navigation';
	import IconAlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';
	import IconArrowDown from '@tabler/icons-svelte/icons/arrow-down';
	import IconArrowUp from '@tabler/icons-svelte/icons/arrow-up';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconX from '@tabler/icons-svelte/icons/x';
	import type { AdminDownloadValues, ReleaseFormValues } from '#types/admin.js';
	import { onDestroy, untrack } from 'svelte';
	import FormActions from './form-actions.svelte';
	import {
		errorClass,
		fieldClass,
		helperClass,
		iconButtonClass,
		labelClass,
		secondaryButtonClass,
		sectionClass,
		sectionHeadingClass
	} from '../_lib/ui.js';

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

	const streamLinkErrors = $derived(Object.entries(errors).filter(([field]) => field.startsWith('streamLinks.')));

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
		} else {
			audioPreviewUrl = initialAudioUrl ?? undefined;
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

{#snippet errorFor(name: string, id: string)}
	{#if errors[name]}
		<p {id} class={errorClass} role="alert">{errors[name]}</p>
	{/if}
{/snippet}

<form method="POST" enctype="multipart/form-data" class="flex flex-col gap-4" onsubmit={() => (submitting = true)}>
	{#if errors._form}
		<p class="rounded-2xl bg-surface p-3 text-sm text-onSurface ring-1 ring-primary/30" role="alert">
			{errors._form}
		</p>
	{/if}
	{#if warnings.length > 0}
		<ul class="flex flex-col gap-1.5 rounded-2xl bg-surface p-4 ring-1 ring-primary/20" role="status">
			{#each warnings as warning (warning)}
				<li class="flex items-start gap-2 text-sm text-onSurface/85">
					<IconAlertTriangle size={16} class="mt-0.5 shrink-0 text-primary" />
					<span>{warning}</span>
				</li>
			{/each}
		</ul>
	{/if}

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Basics</h2>
		{#if nextId}
			<p class={helperClass}>
				Release ID <span class="font-mono font-bold text-onSurface">{nextId}</span> assigned automatically
			</p>
		{/if}

		<label class="flex flex-col gap-1.5">
			<span class={labelClass}>Title</span>
			<input
				name="title"
				bind:value={title}
				required
				class={fieldClass}
				aria-invalid={errors.title ? 'true' : undefined}
				aria-describedby={errors.title ? 'title-error' : undefined}
			/>
			{@render errorFor('title', 'title-error')}
		</label>

		<div class="flex flex-col gap-1.5">
			<label for="release-permalink" class={labelClass}>Permalink</label>
			<input
				id="release-permalink"
				name="permalink"
				bind:value={permalink}
				readonly={mode === 'edit'}
				placeholder={mode === 'edit' ? undefined : 'auto from title'}
				class="{fieldClass} {mode === 'edit' ? 'opacity-70' : ''}"
				aria-invalid={errors.permalink ? 'true' : undefined}
				aria-describedby="permalink-help{errors.permalink ? ' permalink-error' : ''}"
			/>
			<p id="permalink-help" class={helperClass}>
				{mode === 'edit'
					? 'Permalinks cannot be changed after creation.'
					: 'Lowercase letters, digits and single hyphens. Leave empty to derive from the title.'}
			</p>
			{@render errorFor('permalink', 'permalink-error')}
		</div>

		<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
			<label class="flex flex-col gap-1.5">
				<span class={labelClass}>Genre</span>
				<input
					name="genre"
					bind:value={genre}
					required
					class={fieldClass}
					aria-invalid={errors.genre ? 'true' : undefined}
					aria-describedby={errors.genre ? 'genre-error' : undefined}
				/>
				{@render errorFor('genre', 'genre-error')}
			</label>
			<label class="flex flex-col gap-1.5">
				<span class={labelClass}>Release date</span>
				<input
					name="releaseDate"
					type="date"
					bind:value={releaseDate}
					required
					class={fieldClass}
					aria-invalid={errors.releaseDate ? 'true' : undefined}
					aria-describedby={errors.releaseDate ? 'release-date-error' : undefined}
				/>
				{@render errorFor('releaseDate', 'release-date-error')}
			</label>
			<label class="flex flex-col gap-1.5">
				<span class={labelClass}>Label</span>
				<input name="label" bind:value={label} class={fieldClass} />
			</label>
			<label class="flex flex-col gap-1.5">
				<span class={labelClass}>Type</span>
				<input name="type" bind:value={type} placeholder="Original, Remix, VIP" class={fieldClass} />
			</label>
			<label class="flex flex-col gap-1.5">
				<span class={labelClass}>Tempo (BPM)</span>
				<input
					name="tempo"
					type="number"
					min="0.01"
					step="0.01"
					bind:value={tempo}
					class={fieldClass}
					aria-invalid={errors.tempo ? 'true' : undefined}
					aria-describedby={errors.tempo ? 'tempo-error' : undefined}
				/>
				{@render errorFor('tempo', 'tempo-error')}
			</label>
			<label class="flex flex-col gap-1.5">
				<span class={labelClass}>Key</span>
				<input name="key" bind:value={key} placeholder="e.g. F# Minor" class={fieldClass} />
			</label>
		</div>

		<label class="flex min-h-11 cursor-pointer items-start gap-3">
			<input
				type="checkbox"
				name="hiddenBeforeRelease"
				bind:checked={hiddenBeforeRelease}
				class="mt-0.5 h-5 w-5 shrink-0 accent-primary"
			/>
			<span class="text-sm leading-relaxed text-onSurface">
				Hide until release date
				<span class="text-onSurface/75">
					— stays private while the date is in the future, then appears automatically.
				</span>
			</span>
		</label>
	</section>

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Artwork</h2>
		<label class="flex flex-col gap-1.5">
			<span class={labelClass}>Artwork URL</span>
			<input
				name="artUrl"
				type="url"
				bind:value={artUrl}
				required
				placeholder="https://"
				class={fieldClass}
				oninput={() => (artFailed = false)}
				aria-invalid={errors.artUrl ? 'true' : undefined}
				aria-describedby={errors.artUrl ? 'art-url-error' : undefined}
			/>
			{@render errorFor('artUrl', 'art-url-error')}
		</label>
		{#if artUrl && !artFailed}
			<img
				src={artUrl}
				alt="Artwork preview"
				class="aspect-square w-36 rounded-2xl bg-surfaceVariant object-cover"
				onerror={() => (artFailed = true)}
			/>
		{:else if artUrl && artFailed}
			<p class={helperClass}>Preview unavailable for this URL.</p>
		{/if}
	</section>

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Artists</h2>
		{#each artists as _artist, index (index)}
			<div class="flex flex-wrap items-center gap-2">
				<input
					name="artists"
					bind:value={artists[index]}
					required
					aria-label="Artist {index + 1}"
					aria-invalid={errors.artists ? 'true' : undefined}
					aria-describedby={errors.artists ? 'artists-error' : undefined}
					class="{fieldClass} basis-full sm:flex-1 sm:basis-0"
				/>
				<div class="ml-auto flex items-center gap-1.5 sm:contents">
					<button
						type="button"
						class={iconButtonClass}
						disabled={index === 0}
						aria-label="Move artist {index + 1} up"
						onclick={() => moveArtist(index, -1)}
					>
						<IconArrowUp size={16} />
					</button>
					<button
						type="button"
						class={iconButtonClass}
						disabled={index === artists.length - 1}
						aria-label="Move artist {index + 1} down"
						onclick={() => moveArtist(index, 1)}
					>
						<IconArrowDown size={16} />
					</button>
					<button
						type="button"
						class={iconButtonClass}
						disabled={artists.length <= 1}
						aria-label="Remove artist {index + 1}"
						onclick={() => removeArtist(index)}
					>
						<IconX size={16} />
					</button>
				</div>
			</div>
		{/each}
		{@render errorFor('artists', 'artists-error')}
		<button type="button" class="{secondaryButtonClass} w-max" onclick={addArtist}>
			<IconPlus size={16} />
			Add artist
		</button>
	</section>

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Preview audio</h2>
		{#if audioPreviewUrl}
			<audio controls src={audioPreviewUrl} class="w-full"></audio>
		{/if}
		<div class="flex flex-col gap-1.5">
			<label for="release-audio" class={labelClass}>
				{mode === 'create' ? 'MP3 file' : 'Replace MP3 (optional)'}
			</label>
			<input
				id="release-audio"
				type="file"
				name="audio"
				accept=".mp3,audio/mpeg"
				required={mode === 'create'}
				class="block min-h-11 w-full cursor-pointer rounded-lg bg-surfaceVariant/60 p-1 text-base text-onSurface/75 ring-1 ring-surfaceVariant ring-inset file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-lg file:border-0 file:bg-surfaceVariant file:px-4 file:text-sm file:font-medium file:text-onSurface focus:ring-2 focus:ring-primary/60 focus:outline-none sm:text-sm"
				onchange={onAudioChange}
				aria-invalid={errors.audioUrl ? 'true' : undefined}
				aria-describedby="audio-help{errors.audioUrl ? ' audio-url-error' : ''}"
			/>
			<p id="audio-help" class={helperClass}>
				MP3, max 20 MB. Saved as <span class="font-mono">/tracks/&lt;permalink&gt;.mp3</span>.
			</p>
			{@render errorFor('audioUrl', 'audio-url-error')}
		</div>
	</section>

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Streaming links</h2>

		<div class="flex flex-col gap-2.5">
			<div class="flex flex-col gap-1">
				<span class={labelClass}>Find links automatically</span>
				<p class="{helperClass} leading-relaxed">
					Use an existing SoundCloud or Spotify link, or this release's title and artists.
				</p>
			</div>
			<input
				type="url"
				bind:value={seedUrl}
				placeholder="Seed link (https://…)"
				aria-label="Seed link (optional)"
				class={fieldClass}
			/>
			<div class="flex flex-wrap items-center gap-2">
				<button type="button" class={secondaryButtonClass} disabled={finding} aria-busy={finding} onclick={findLinks}>
					{finding ? 'Finding…' : 'Find links'}
				</button>
				{#if findInfo}
					<span class="text-xs text-onSurface/75" role="status">{findInfo}</span>
				{/if}
			</div>
			{#if findError}
				<p class="{errorClass} flex items-start gap-1.5" role="alert">
					<IconAlertTriangle size={15} class="mt-0.5 shrink-0" />
					<span>{findError}</span>
				</p>
			{/if}
			{#if findWarnings.length > 0}
				<ul class="flex flex-col gap-1">
					{#each findWarnings as warning (warning)}
						<li class="flex items-start gap-1.5 text-xs text-onSurface/75">
							<IconAlertTriangle size={14} class="mt-0.5 shrink-0" />
							<span>{warning}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</div>

		<label class="flex flex-col gap-1.5">
			<span class={labelClass}>Links (one per line)</span>
			<textarea
				name="streamLinks"
				bind:value={streamLinks}
				rows="5"
				class="{fieldClass} font-mono sm:text-xs"
				aria-invalid={streamLinkErrors.length > 0 ? 'true' : undefined}
				aria-describedby={streamLinkErrors.length > 0
					? streamLinkErrors.map((_, index) => `stream-links-error-${index}`).join(' ')
					: undefined}></textarea>
			{#each streamLinkErrors as [key, message], index (key)}
				<p id="stream-links-error-{index}" class={errorClass} role="alert">{message}</p>
			{/each}
		</label>
	</section>

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Downloads</h2>
		{#if downloads.length === 0}
			<p class={helperClass}>No download files yet.</p>
		{/if}
		{#each downloads as _download, index (index)}
			<div class="flex flex-col gap-2">
				<div class="flex items-center justify-between gap-2">
					<span class={labelClass}>Download {index + 1}</span>
					<button
						type="button"
						class={iconButtonClass}
						aria-label="Remove download {index + 1}"
						onclick={() => removeDownload(index)}
					>
						<IconX size={16} />
					</button>
				</div>
				<input
					name="downloadUrl"
					type="url"
					placeholder="https://…"
					bind:value={downloads[index].url}
					aria-label="Download {index + 1} URL"
					aria-invalid={errors[`downloads.${index}.url`] ? 'true' : undefined}
					aria-describedby={errors[`downloads.${index}.url`] ? `download-${index}-url-error` : undefined}
					class={fieldClass}
				/>
				{#if errors[`downloads.${index}.url`]}
					<p id="download-{index}-url-error" class={errorClass} role="alert">
						{errors[`downloads.${index}.url`]}
					</p>
				{/if}
				<div class="flex items-center gap-2">
					<input
						name="downloadEdit"
						placeholder="Edit (e.g. Extended Mix)"
						bind:value={downloads[index].edit}
						aria-label="Download {index + 1} edit"
						aria-invalid={errors[`downloads.${index}.edit`] ? 'true' : undefined}
						aria-describedby={errors[`downloads.${index}.edit`] ? `download-${index}-edit-error` : undefined}
						class="{fieldClass} flex-1"
					/>
					<select
						name="downloadFormat"
						bind:value={downloads[index].format}
						aria-label="Download {index + 1} format"
						aria-invalid={errors[`downloads.${index}.format`] ? 'true' : undefined}
						class="{fieldClass} !w-24 shrink-0"
					>
						<option value="mp3">mp3</option>
						<option value="wav">wav</option>
					</select>
				</div>
				{#if errors[`downloads.${index}.edit`]}
					<p id="download-{index}-edit-error" class={errorClass} role="alert">
						{errors[`downloads.${index}.edit`]}
					</p>
				{/if}
				{#if errors[`downloads.${index}.format`]}
					<p class={errorClass} role="alert">{errors[`downloads.${index}.format`]}</p>
				{/if}
			</div>
		{/each}
		<button type="button" class="{secondaryButtonClass} w-max" onclick={addDownload}>
			<IconPlus size={16} />
			Add download
		</button>
	</section>

	<FormActions label={mode === 'create' ? 'Create release' : 'Save changes'} />
</form>
