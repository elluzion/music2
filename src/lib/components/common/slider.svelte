<script lang="ts">
	import { createSlider, melt } from '@melt-ui/svelte';
	import { get, writable } from 'svelte/store';

	interface Props {
		value?: number;
		min?: number;
		max?: number;
		step?: number;
		defaultValue?: number[];
		/** `onPrimary` is for sliders that sit on a coloured surface. */
		tone?: 'default' | 'onPrimary';
		/** Fills the parent instead of the default 200px track. */
		wide?: boolean;
		[key: string]: any;
		onchange?: (num: number) => void;
	}

	let {
		value = $bindable(0),
		min = 0,
		max = 100,
		step = 1,
		defaultValue = [30],
		tone = 'default',
		wide = false,
		onchange = undefined,
		...rest
	}: Props = $props();

	const {
		elements: { root, range, thumbs },
		states: { value: vv },
		options
	} = createSlider({
		get defaultValue() {
			return defaultValue;
		},
		get min() {
			return min;
		},
		get max() {
			return max;
		},
		get step() {
			return step;
		},
		value: writable<number[]>([value])
	});

	$effect(() => {
		options.min.set(min);
		options.max.set(max);
		options.step.set(step);
	});

	// Melt's internal store only updates on pointer/keyboard interaction, so
	// external value changes (reset, presets, playback) must be pushed back in
	// or keyboard stepping starts from a stale position.
	$effect(() => {
		const next = value;
		if (get(vv)[0] !== next) vv.set([next]);
	});

	vv.subscribe((newValue) => {
		if (!newValue || newValue[0] === value) return;

		value = newValue[0];
		if (onchange) {
			onchange(value);
		}
	});
</script>

<span use:melt={$root} {...rest} class="relative flex h-5 {wide ? 'w-full min-w-0' : 'w-50'} items-center {rest.class}">
	<span class="slider-track h-1 w-full rounded-full bg-secondary/25" class:on-primary={tone === 'onPrimary'}>
		<span
			use:melt={$range}
			style="width: {(100 * value) / max}%;"
			class="slider-range block h-1 w-full rounded-full bg-primary"
			class:on-primary={tone === 'onPrimary'}
		></span>
	</span>

	<span
		use:melt={$thumbs[0]}
		style="position: absolute; translate: -50%; left: calc(100% * {value / max});"
		class="slider-thumb h-4 w-4 rounded-full bg-primary transition-transform focus:scale-125 focus:ring-0"
		class:on-primary={tone === 'onPrimary'}
	></span>
</span>

<style lang="postcss">
	@reference '../../../app.css';

	.on-primary {
		@apply bg-onPrimary/30;
	}

	.slider-range.on-primary,
	.slider-thumb.on-primary {
		@apply bg-onPrimary;
	}
</style>
