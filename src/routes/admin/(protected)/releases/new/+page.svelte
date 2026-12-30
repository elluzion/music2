<script lang="ts">
	import ReleaseForm from '../../../_components/release-form.svelte';
	import { headingClass, helperClass } from '../../../_lib/ui.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>New release | Admin | Elluzion</title>
</svelte:head>

<div class="flex flex-col gap-1">
	<h1 class={headingClass}>New release</h1>
	<p class={helperClass}>Add the release facts, upload a preview MP3 and link the streaming pages.</p>
</div>

<ReleaseForm
	mode="create"
	values={form?.values ?? data.values}
	errors={form?.errors ?? {}}
	warnings={form?.warnings ?? []}
	nextId={data.nextId}
/>
