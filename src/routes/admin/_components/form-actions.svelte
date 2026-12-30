<script lang="ts">
	import Button from '#components/common/button.svelte';
	import { primaryButtonClass } from '../_lib/ui.js';

	let { label, cancelHref = '/admin' }: { label: string; cancelHref?: string } = $props();
</script>

<div
	class="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 flex items-center justify-between gap-3 rounded-full bg-surface p-2 pl-4 shadow-xl shadow-secondary/15 dark:shadow-black/50"
>
	<a
		href={cancelHref}
		class="inline-flex min-h-11 items-center rounded-lg px-2 text-sm font-medium text-onSurface/75 underline-offset-2 hover:text-onSurface hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
	>
		Cancel
	</a>
	<Button type="submit" class="{primaryButtonClass} h-12 px-5">{label}</Button>
</div>
