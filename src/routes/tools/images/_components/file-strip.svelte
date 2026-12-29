<script lang="ts">
	import Spinner from '#components/common/spinner.svelte';
	import IconAlertCircle from '@tabler/icons-svelte/icons/alert-circle';
	import IconPhoto from '@tabler/icons-svelte/icons/photo';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconX from '@tabler/icons-svelte/icons/x';
	import { flip } from 'svelte/animate';
	import { ACCEPTED_INPUT } from '../_lib/formats.js';
	import type { ImageJob } from '../_lib/types.js';

	interface Props {
		jobs: ImageJob[];
		activeId?: string;
		onselect: (id: string) => void;
		onremove: (id: string) => void;
		onclear: () => void;
		onfiles: (files: FileList | null | undefined) => void;
	}

	let { jobs, activeId, onselect, onremove, onclear, onfiles }: Props = $props();

	let input = $state<HTMLInputElement>();
</script>

<section class="flex flex-col gap-2" aria-label="Files">
	<div class="flex items-baseline justify-between gap-3 px-1">
		<span class="text-sm font-semibold">
			Files
			<span class="font-mono text-xs font-normal text-secondary">{jobs.length}</span>
		</span>
		<button
			type="button"
			class="cursor-pointer font-mono text-xs font-bold text-secondary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			onclick={onclear}
		>
			Remove all
		</button>
	</div>

	<div class="flex gap-2 overflow-x-auto p-1">
		{#each jobs as job (job.id)}
			<div class="relative shrink-0" animate:flip={{ duration: 180 }}>
				<button
					type="button"
					class="relative grid h-16 w-16 cursor-pointer place-items-center overflow-hidden rounded-xl bg-surface transition-[box-shadow,filter] duration-200 ring-inset focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none {activeId ===
					job.id
						? 'ring-2 ring-primary'
						: 'ring-1 ring-surfaceVariant hover:ring-secondary/40'}"
					aria-pressed={activeId === job.id}
					title={job.name}
					onclick={() => onselect(job.id)}
				>
					{#if job.thumbUrl}
						<img src={job.thumbUrl} alt="" class="h-full w-full object-cover" draggable="false" />
					{:else}
						<IconPhoto size={18} class="text-secondary" />
					{/if}

					{#if job.isRaw}
						<span
							class="absolute bottom-0 left-0 rounded-tr-md bg-background/85 px-1 py-0.5 font-mono text-xs leading-none font-bold backdrop-blur-sm"
						>
							RAW
						</span>
					{/if}

					{#if job.status === 'decoding' || job.status === 'encoding'}
						<span class="absolute inset-0 grid place-items-center bg-background/45">
							<Spinner />
						</span>
					{:else if job.status === 'error'}
						<span class="absolute inset-0 grid place-items-center bg-background/60">
							<IconAlertCircle size={16} class="text-primary" />
						</span>
					{/if}
				</button>

				<button
					type="button"
					class="absolute -top-1 -right-1 grid h-5 w-5 cursor-pointer place-items-center rounded-full bg-surface text-secondary ring-1 ring-surfaceVariant transition-colors hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
					aria-label="Remove {job.name}"
					onclick={() => onremove(job.id)}
				>
					<IconX size={11} />
				</button>
			</div>
		{/each}

		<button
			type="button"
			class="grid h-16 w-16 shrink-0 cursor-pointer place-items-center rounded-xl bg-surface text-secondary ring-1 ring-surfaceVariant transition-colors ring-inset hover:text-onSurface hover:ring-secondary/40 focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			onclick={() => input?.click()}
			aria-label="Add more images"
		>
			<IconPlus size={18} />
		</button>

		<input
			bind:this={input}
			type="file"
			accept={ACCEPTED_INPUT}
			multiple
			class="sr-only"
			onchange={(event) => {
				onfiles(event.currentTarget.files);
				event.currentTarget.value = '';
			}}
		/>
	</div>
</section>
