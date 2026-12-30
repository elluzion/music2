<script lang="ts">
	import ReleaseForm from '../../../_components/release-form.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>New release | Admin | Elluzion</title>
</svelte:head>

<h1 class="text-3xl!">New release</h1>

<ReleaseForm
	mode="create"
	values={form?.values ?? data.values}
	errors={form?.errors ?? {}}
	warnings={form?.warnings ?? []}
	nextId={data.nextId}
/>
