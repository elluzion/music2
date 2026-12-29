<script lang="ts">
	import { formatDuration } from '#lib/helpers/date.js';
	import IconX from '@tabler/icons-svelte/icons/x';
	import { flip } from 'svelte/animate';
	import type { AnalysisRecord } from '../_lib/types.js';
	import { formatKey } from '../_lib/utils.js';

	interface Props {
		records: AnalysisRecord[];
		activeId?: string;
		onSelect: (id: string) => void;
		onRemove: (id: string) => void;
	}

	let { records, activeId, onSelect, onRemove }: Props = $props();

	const particles = Array.from({ length: 16 }, (_, index) => {
		const angle = (index / 16) * Math.PI * 2 + Math.PI / 7;
		const distance = 34 + (index % 4) * 10;

		return {
			x: Math.round(Math.cos(angle) * distance),
			y: Math.round(Math.sin(angle) * distance),
			delay: (index % 5) * 8
		};
	});

	/** The row keeps its space for the animation, then leaves. Matches the puff duration. */
	const DISSOLVE_MS = 300;

	let dissolving = $state<string[]>([]);

	function motionOff() {
		return typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	function isDissolving(id: string) {
		return dissolving.includes(id);
	}

	function dissolve(id: string) {
		if (motionOff()) {
			onRemove(id);
			return;
		}

		if (isDissolving(id)) return;

		dissolving = [...dissolving, id];
		window.setTimeout(() => {
			dissolving = dissolving.filter((entry) => entry !== id);
			onRemove(id);
		}, DISSOLVE_MS);
	}

	function dissolveAll() {
		for (const record of records) dissolve(record.id);
	}

	function savedAt(timestamp: number) {
		return new Date(timestamp).toLocaleString(undefined, {
			month: 'short',
			day: 'numeric',
			hour: '2-digit',
			minute: '2-digit'
		});
	}

	function summary(record: AnalysisRecord) {
		const parts: string[] = [];

		if (record.result.keyData) {
			parts.push(formatKey(record.result.keyData.key, record.result.keyData.scale));
		}
		if (record.result.tempo) {
			parts.push(`${record.result.tempo} BPM`);
		}
		if (record.result.loudness && Number.isFinite(record.result.loudness.overall)) {
			parts.push(`${record.result.loudness.overall.toFixed(1)} LUFS`);
		}

		parts.push(formatDuration(Math.round(record.duration)));

		return parts.join(' · ');
	}
</script>

<section class="flex flex-col gap-2" aria-label="Analyzed tracks">
	<div class="flex items-center justify-between gap-3 px-1">
		<h3 class="py-0 text-xl">History</h3>
		<button
			type="button"
			class="cursor-pointer font-mono text-xs font-bold text-secondary underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
			onclick={dissolveAll}
		>
			Clear all
		</button>
	</div>

	{#each records as record (record.id)}
		<div
			class="relative flex items-stretch gap-1"
			class:poofing={isDissolving(record.id)}
			animate:flip={{ duration: 180 }}
		>
			<span class="poof" aria-hidden="true">
				<span class="puff"></span>
				{#each particles as particle}
					<span class="particle" style="--x: {particle.x}px; --y: {particle.y}px; --delay: {particle.delay}ms"></span>
				{/each}
			</span>

			<button
				type="button"
				class="flex min-w-0 grow cursor-pointer items-center justify-between gap-3 rounded-2xl rounded-r-md bg-surface p-3 text-left transition-all duration-300 hover:bg-surfaceVariant hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none {activeId ===
				record.id
					? 'bg-primary/5 ring-1 ring-primary/50 ring-inset'
					: ''}"
				aria-pressed={activeId === record.id}
				onclick={() => !isDissolving(record.id) && onSelect(record.id)}
			>
				<span class="flex min-w-0 flex-col gap-1.5">
					<span class="truncate font-mono text-sm font-semibold" title={record.name}>{record.name}</span>
					<span class="font-mono text-xs text-secondary tabular-nums">{summary(record)}</span>
				</span>
				<span class="shrink-0 font-mono text-xs text-secondary tabular-nums">{savedAt(record.createdAt)}</span>
			</button>

			<button
				type="button"
				class="grid w-10 shrink-0 cursor-pointer place-items-center rounded-2xl rounded-l-md bg-surface text-secondary transition-colors hover:bg-surfaceVariant hover:text-onSurface focus-visible:ring-2 focus-visible:ring-primary/60 focus-visible:outline-none"
				aria-label="Remove {record.name} from analyzed tracks"
				onclick={() => dissolve(record.id)}
			>
				<IconX size={16} />
			</button>
		</div>
	{/each}
</section>

<style>
	.poof {
		position: absolute;
		inset: 0;
		z-index: 1;
		overflow: visible;
		pointer-events: none;

		.puff,
		.particle {
			position: absolute;
			left: 50%;
			top: 50%;
			border-radius: 999px;
			opacity: 0;
		}

		.puff {
			width: 4.5rem;
			height: 4.5rem;
			margin: -2.25rem;
			background: radial-gradient(
				circle,
				color-mix(in oklab, var(--color-primary) 45%, transparent) 0%,
				transparent 70%
			);
		}

		.particle {
			width: 7px;
			height: 7px;
			background: var(--color-primary);
			box-shadow: 0 0 10px color-mix(in oklab, var(--color-primary) 60%, transparent);

			&:nth-child(3n) {
				width: 4px;
				height: 4px;
				background: var(--color-secondary);
				box-shadow: none;
			}

			&:nth-child(4n) {
				width: 10px;
				height: 10px;
			}
		}

		@media (prefers-reduced-motion: reduce) {
			display: none;
		}
	}

	/* Content goes first; the row holds its space for the animation, then it leaves. */
	.poofing {
		pointer-events: none;

		& > button {
			animation: vanish 160ms ease-in forwards;
		}

		.puff {
			animation: puff 480ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
		}

		.particle {
			animation: particle 440ms cubic-bezier(0.22, 1, 0.36, 1) var(--delay) forwards;
		}
	}

	@keyframes vanish {
		to {
			opacity: 0;
			transform: scale(0.97) translateY(-2px);
		}
	}

	@keyframes puff {
		from {
			opacity: 0.7;
			transform: scale(0.35);
		}
		to {
			opacity: 0;
			transform: scale(2.4);
		}
	}

	@keyframes particle {
		0% {
			opacity: 1;
			transform: translate(-50%, -50%) scale(1);
		}
		55% {
			opacity: 0.9;
		}
		100% {
			opacity: 0;
			transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) scale(0.25);
		}
	}
</style>
