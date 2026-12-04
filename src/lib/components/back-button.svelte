<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import Overlay from './common/overlay.svelte';

	let isScrolled = $state(false);
	let hasInternalHistory = $state(false);

	afterNavigate((navigation) => {
		if (navigation.type !== 'enter') hasInternalHistory = true;
	});

	function goBack() {
		if (hasInternalHistory) {
			history.back();
			return;
		}

		goto('/', { replaceState: true });
	}

	onMount(() => {
		window.addEventListener('scroll', () => (isScrolled = window.scrollY > 16));
	});
</script>

<Overlay>
	<div class="fixed inset-0 h-min w-full p-4">
		<!-- svelte-ignore a11y_click_events_have_key_events -->
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<!-- svelte-ignore a11y_missing_attribute -->
		<a
			onclick={goBack}
			class:bg-surface={isScrolled}
			class:!px-3={isScrolled}
			class="back-button cursor-pointer rounded-full p-2 px-0 text-sm font-medium text-secondary underline-offset-2 transition-all duration-300 hover:underline"
		>
			&lt;&lt; go back
		</a>
	</div>
</Overlay>

<style>
	.back-button {
		view-transition-name: back-button;
	}
</style>
