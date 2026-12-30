<script lang="ts">
	import ReleaseForm from '../../../_components/release-form.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	function confirmDelete(event: SubmitEvent) {
		if (!confirm('Delete this release? This cannot be undone.')) event.preventDefault();
	}
</script>

<svelte:head>
	<title>Edit release | Admin | Elluzion</title>
</svelte:head>

<div class="flex flex-wrap items-start justify-between gap-3">
	<div class="flex flex-col gap-1">
		<h1 class="text-3xl!">Edit release</h1>
		<p>
			Public path:
			<a href={data.publicUrl} class="font-mono text-xs text-onSurface underline-offset-2 hover:underline">
				{data.publicUrl}
			</a>
		</p>
	</div>
	<span
		class="rounded-full px-2.5 py-1 font-mono text-xs font-bold uppercase {data.status === 'published'
			? 'bg-primary/15 text-primary'
			: 'bg-secondary/20 text-secondary'}"
	>
		{data.status}
	</span>
</div>

{#if data.status === 'scheduled'}
	<p class="rounded-xl bg-surface p-3 text-xs">
		Hidden until its release date passes; it becomes public automatically on that date.
	</p>
{/if}

{#if data.saved && !form}
	<p class="rounded-xl bg-surface p-3 text-sm" role="status">Release saved.</p>
{/if}

<ReleaseForm
	mode="edit"
	values={form?.values ?? data.values}
	errors={form?.errors ?? {}}
	warnings={form?.warnings ?? []}
	existingAudioUrl={data.audioUrl}
/>

<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4 ring-1 ring-primary/20">
	<h2 class="text-xl!">Delete release</h2>
	<form method="POST" action="?/delete" class="flex flex-col gap-3" onsubmit={confirmDelete}>
		<label class="flex items-center gap-3">
			<input type="checkbox" name="deleteAudio" class="h-5 w-5 accent-primary" />
			<span class="text-sm">Also delete the preview audio file from static/tracks</span>
		</label>
		<button
			type="submit"
			class="h-11 w-max cursor-pointer rounded-lg bg-surfaceVariant px-4 text-sm font-medium text-primary"
		>
			Delete release
		</button>
	</form>
</section>
