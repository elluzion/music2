<script lang="ts">
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';

	interface Props {
		/** Scroll the page to `top`. Wired to Lenis so dragging stays smooth. */
		onscroll?: (top: number) => void;
	}

	let { onscroll = undefined }: Props = $props();

	const MIN_THUMB = 36;
	const PADDING = 4;

	let viewport = $state(0);
	let content = $state(0);
	let thumbHeight = $state(0);
	let thumbTop = $state(0);
	let scrollable = $state(false);
	let dragging = $state(false);

	let dragStartY = 0;
	let dragStartScroll = 0;
	let frame = 0;

	function measure() {
		const root = document.documentElement;
		viewport = root.clientHeight;
		content = root.scrollHeight;
		scrollable = content > viewport + 1;
		if (!scrollable) return;

		const track = viewport - PADDING * 2;
		thumbHeight = Math.max(MIN_THUMB, (viewport / content) * track);

		const maxOffset = track - thumbHeight;
		const maxScroll = content - viewport;
		thumbTop = maxScroll > 0 ? (window.scrollY / maxScroll) * maxOffset : 0;
	}

	function schedule() {
		if (frame) return;
		frame = requestAnimationFrame(() => {
			frame = 0;
			measure();
		});
	}

	// A new page has a different height, so the thumb must be sized again even
	// when the scroll position stays at the top.
	afterNavigate(schedule);

	onMount(() => {
		schedule();
		window.addEventListener('scroll', schedule, { passive: true });
		window.addEventListener('resize', schedule);

		const observer = new ResizeObserver(schedule);
		observer.observe(document.documentElement);

		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('scroll', schedule);
			window.removeEventListener('resize', schedule);
			observer.disconnect();
		};
	});

	function scrollTo(top: number) {
		if (onscroll) onscroll(top);
		else window.scrollTo({ top });
	}

	function onPointerDown(event: PointerEvent) {
		if (!scrollable) return;

		dragging = true;
		dragStartY = event.clientY;
		dragStartScroll = window.scrollY;
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		event.preventDefault();
	}

	function onPointerMove(event: PointerEvent) {
		if (!dragging) return;

		const maxOffset = viewport - PADDING * 2 - thumbHeight;
		const maxScroll = content - viewport;
		if (maxOffset <= 0 || maxScroll <= 0) return;

		const delta = ((event.clientY - dragStartY) / maxOffset) * maxScroll;
		scrollTo(dragStartScroll + delta);
	}

	function onPointerUp(event: PointerEvent) {
		if (!dragging) return;

		dragging = false;
		(event.currentTarget as HTMLElement).releasePointerCapture?.(event.pointerId);
	}
</script>

<div class="scrollbar" class:is-visible={scrollable} aria-hidden="true">
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div
		class="thumb"
		class:dragging
		style="height: {thumbHeight}px; transform: translateY({PADDING + thumbTop}px)"
		onpointerdown={onPointerDown}
		onpointermove={onPointerMove}
		onpointerup={onPointerUp}
		onpointercancel={onPointerUp}
	></div>
</div>

<style lang="postcss">
	@reference '../../app.css';

	.scrollbar {
		@apply pointer-events-none fixed inset-y-0 right-0 z-50 hidden w-2.5;
	}

	/* A page transition captures the page twice; the bar stays out of both so
	   it can never slide or fade with the content. */
	:global(html.is-transitioning) .scrollbar {
		display: none;
	}

	.scrollbar.is-visible {
		@apply block;
	}

	.thumb {
		@apply pointer-events-auto absolute right-1 w-1.5 cursor-grab rounded-full bg-secondary/40;
		@apply transition-[background-color] duration-200 hover:bg-secondary/60;
	}

	.thumb.dragging {
		@apply cursor-grabbing bg-secondary/60;
	}

	/* Touch browsers already have an overlay scrollbar; keep the native one. */
	@media (hover: none), (pointer: coarse) {
		.scrollbar.is-visible {
			display: none;
		}
	}
</style>
