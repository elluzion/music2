<script lang="ts">
	import PlayerWidget from '#lib/components/player-widget.svelte';
	import { formatDuration } from '#lib/helpers/date.js';
	import type { WaveformPeaks } from '../_lib/types.js';
	import { fileTypeLabel, formatChannels, formatFileSize } from '../_lib/utils.js';
	import Waveform from './waveform.svelte';

	interface Props {
		/** Present while the file is available in this session; saved records have none. */
		file?: File;
		name: string;
		size: number;
		type?: string;
		info?: { duration: number; channels: number };
		bitrate?: number;
		peaks?: WaveformPeaks;
	}

	let { file, name, size, type, info, bitrate, peaks }: Props = $props();

	let progress = $state(0);
</script>

<section class="flex flex-col overflow-hidden rounded-2xl bg-surface p-4" aria-label="Track">
	{#if peaks}
		<div class="mb-4 overflow-hidden">
			<Waveform upper={peaks.upper} lower={peaks.lower} label="Waveform of {name}" {progress} />
		</div>
	{/if}

	<div class="flex items-center gap-2.5">
		<span class="truncate font-mono text-sm font-semibold" title={name}>{name}</span>
	</div>

	<div class="track-sleeve mt-2 flex flex-wrap gap-x-3 gap-y-1 font-mono text-xs text-secondary tabular-nums">
		{#if info}
			<span>{formatDuration(Math.round(info.duration))}</span>
			<span>{formatChannels(info.channels)}</span>
		{/if}
		<span>{formatFileSize(size)}</span>
		{#if bitrate}
			<span>~{bitrate} kbps</span>
		{/if}
		<span>{fileTypeLabel(name, type)}</span>
	</div>

	{#if file}
		<div class="mt-4">
			<PlayerWidget {file} frame={false} bind:progress />
		</div>
	{/if}
</section>
