<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/check';
	import IconExternalLink from '@tabler/icons-svelte/icons/external-link';
	import ReleaseForm from '../../../_components/release-form.svelte';
	import StatusBadge from '../../../_components/status-badge.svelte';
	import { headingClass, helperClass, sectionClass, sectionHeadingClass } from '../../../_lib/ui.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	function confirmDelete(event: SubmitEvent) {
		if (!confirm('Delete this release? This cannot be undone.')) event.preventDefault();
	}
</script>

<svelte:head>
	<title>Edit release | Admin | Elluzion</title>
</svelte:head>

<div class="flex flex-col gap-2">
	<div class="flex flex-wrap items-center justify-between gap-2">
		<h1 class={headingClass}>Edit release</h1>
		<StatusBadge status={data.status} />
	</div>
	<a
		href={data.publicUrl}
		target="_blank"
		rel="noreferrer"
		class="inline-flex min-h-11 w-max max-w-full items-center gap-1.5 rounded-lg text-sm font-medium text-onSurface/75 underline-offset-2 transition-colors hover:text-onSurface hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
	>
		<IconExternalLink size={15} class="shrink-0" />
		<span class="shrink-0">View public page</span>
		<span class="truncate font-mono text-xs text-onSurface/75">{data.publicUrl}</span>
	</a>
</div>

{#if data.status === 'scheduled'}
	<p class="rounded-2xl bg-surface p-4 text-sm text-onSurface/75">
		Hidden until its release date passes; it becomes public automatically on that date.
	</p>
{/if}

{#if data.saved && !form}
	<p class="flex items-center gap-2 rounded-2xl bg-surface p-3 text-sm text-onSurface" role="status">
		<IconCheck size={16} class="shrink-0 text-onSurface/75" />
		Release saved.
	</p>
{/if}

<ReleaseForm
	mode="edit"
	values={form?.values ?? data.values}
	errors={form?.errors ?? {}}
	warnings={form?.warnings ?? []}
	existingAudioUrl={data.audioUrl}
/>

<section class="{sectionClass} ring-1 ring-primary/20">
	<h2 class={sectionHeadingClass}>Delete release</h2>
	<p class={helperClass}>Removing a release takes it off the public site immediately. This cannot be undone.</p>
	<form method="POST" action="?/delete" class="flex flex-col gap-3" onsubmit={confirmDelete}>
		<label class="flex min-h-11 cursor-pointer items-start gap-3">
			<input type="checkbox" name="deleteAudio" class="mt-0.5 h-5 w-5 shrink-0 accent-primary" />
			<span class="text-sm leading-relaxed text-onSurface">Also delete the preview MP3 file</span>
		</label>
		<button
			type="submit"
			class="inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg bg-surface px-4 text-sm font-medium text-primary ring-1 ring-primary/30 transition-colors hover:bg-primary/5 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none sm:w-max"
		>
			Delete release
		</button>
	</form>
</section>
