<script lang="ts">
	import Button from '#components/ui/button.svelte';
	import { IconChevronUp } from '@tabler/icons-svelte';
	import { onDestroy, onMount } from 'svelte';
	import Overlay from './ui/overlay.svelte';
	interface Props {
		children?: import('svelte').Snippet;
		preview?: import('svelte').Snippet;
	}

	let { children, preview }: Props = $props();

	const DURATION = 300;
	const CONTENT_DELAY = 150;

	let isMounted = $state(false);
	let isExpanded = $state(false);
	let isAnimating = $state(false);
	let sheet = $state<HTMLDivElement>();
	let previewContent = $state<HTMLDivElement>();
	let content = $state<HTMLDivElement>();

	let previewWidth = $state(0);
	let expandedHeight = $state(0);

	let expandedClass = $derived(isExpanded ? 'expanded' : '');

	let settleTimer: ReturnType<typeof setTimeout> | undefined;

	//#region Public functions
	export function toggleShow() {
		if (!isExpanded) updateContentHeight();

		isExpanded = !isExpanded;
		isAnimating = true;
		clearTimeout(settleTimer);
		// Reduced motion skips the transition, so this is the only signal.
		settleTimer = setTimeout(settle, DURATION + CONTENT_DELAY + 200);
	}
	//#endregion

	//#region Private functions
	function updatePreviewWidth() {
		if (isExpanded || isAnimating) return;

		previewWidth =
			(previewContent?.offsetWidth || 0) /* Preview */ +
			40 /* Button */ +
			24 /* PaddingLeft */ +
			8 /* PaddingRight */ +
			16; /* Gap */
	}

	// In the pill the text wraps onto lines it won't use once open, so measure at the open width.
	function updateContentHeight() {
		const probingSheet = isExpanded ? undefined : sheet;

		probingSheet?.classList.add('measuring');
		expandedHeight = (content?.offsetHeight || 0) + 16;
		probingSheet?.classList.remove('measuring');
	}

	function measure() {
		if (!isAnimating) updateContentHeight();
	}

	function settle(event?: TransitionEvent) {
		if (event && (event.target !== sheet || !/^(width|height)$/.test(event.propertyName))) return;
		if (!isAnimating) return;

		clearTimeout(settleTimer);
		isAnimating = false;
		updatePreviewWidth();
		updateContentHeight();
	}
	//#endregion

	//#region Hook
	onMount(() => {
		document.body.classList.add('has-info-sheet');
		updatePreviewWidth();
		updateContentHeight();

		// Web fonts swap in after first paint and change the wrapping.
		document.fonts?.ready.then(() => {
			updatePreviewWidth();
			measure();
		});

		window.addEventListener('resize', measure);
		isMounted = true;
	});

	onDestroy(() => {
		clearTimeout(settleTimer);
		if (typeof window === 'undefined') return;
		window.removeEventListener('resize', measure);
		document.body.classList.remove('has-info-sheet');
	});
	//#endregion
</script>

<Overlay>
	<!-- Info Sheet Container -->
	<div id="infoSheetContainer" class={isMounted ? 'opacity-100' : 'opacity-0'}>
		<!-- Info Sheet -->
		<div
			id="infoSheet"
			bind:this={sheet}
			class="{expandedClass} {isAnimating ? 'animating' : ''}"
			style="
      {isExpanded ? '' : `width: ${previewWidth}px;`}
      {isExpanded ? `height: ${expandedHeight}px` : ''};
      transition-delay: {isExpanded ? 0 : CONTENT_DELAY}ms"
			ontransitionend={settle}
		>
			<!-- Content -->
			<div
				id="content"
				bind:this={content}
				style="opacity: {isExpanded ? 1 : 0}; transition-delay: {!isExpanded ? 0 : CONTENT_DELAY}ms;"
				class={expandedClass}
			>
				{@render children?.()}
			</div>
			<!-- Preview -->
			<div id="preview" class={expandedClass}>
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<!-- svelte-ignore a11y_no_static_element_interactions -->
				<div
					id="previewContent"
					style="transition-delay: {isExpanded ? 0 : CONTENT_DELAY}ms;"
					class={expandedClass}
					bind:this={previewContent}
					onclick={() => {
						if (!isExpanded) toggleShow();
					}}
				>
					{@render preview?.()}
				</div>
				<Button size="icon" class="z-10 flex cursor-pointer items-center justify-center" onclick={toggleShow}>
					<IconChevronUp class="transition-transform {isExpanded && 'rotate-180'} duration-300" />
				</Button>
			</div>
		</div>
	</div>
</Overlay>

<style lang="postcss">
	@reference '../../app.css';

	/* Info Sheet */

	#infoSheetContainer {
		@apply pointer-events-none fixed inset-0 z-40 flex h-dvh w-full items-end justify-center overflow-hidden p-4 transition-opacity delay-200 xs:p-6;
	}
	#infoSheet {
		@apply pointer-events-auto flex h-14 items-end overflow-hidden rounded-[28px] border border-outline glass p-2 shadow-xl shadow-secondary/15 transition-[width,height] duration-300 dark:shadow-black/50;

		&.expanded {
			@apply w-full md:w-125;
		}

		/* Forces the open width for the height read without touching the animated width. */
		&.measuring {
			min-width: min(100%, 31.25rem);
		}

		/* iOS re-samples the backdrop blur every frame of a resize, so swap it out while moving. */
		@supports (-webkit-touch-callout: none) {
			&.animating {
				@apply backdrop-blur-none;
				transform: translateZ(0);
				background-color: --alpha(var(--color-surface) / 85%);
			}
		}
	}

	#preview {
		@apply flex w-full items-center gap-4 pl-4;

		&.expanded {
			@apply justify-end;
		}
	}

	#previewContent {
		/* translate and filter: v4 uses the standalone properties for translate-y-5 and blur-md. */
		@apply grow transition-[opacity,translate,filter] duration-200 select-none;

		&.expanded {
			@apply translate-y-5 opacity-0 blur-md;
		}
	}

	#content {
		@apply pointer-events-none absolute flex h-min flex-col gap-2 p-4 transition-opacity duration-300 select-none;
		@apply w-[calc(100%-32px-16px)] xs:w-[calc(100%-48px-16px)] md:w-121;

		&.expanded {
			@apply pointer-events-auto select-auto;
		}
	}
</style>
