<script lang="ts">
	import type { ReleaseStatus } from '#types/admin.js';

	let { status }: { status: ReleaseStatus } = $props();
</script>

<span
	class="inline-flex shrink-0 items-center rounded-full bg-surfaceVariant px-2.5 py-1 font-mono text-xs font-bold text-onSurface/75"
>
	{status}
</span>
