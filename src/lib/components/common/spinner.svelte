<script lang="ts">
	interface Props {
		size?: number;
		class?: string;
	}

	let { size = 14, class: className = '' }: Props = $props();
</script>

<span
	class="inline-block shrink-0 rounded-full border-2 border-primary/25 border-t-primary {className}"
	style="width: {size}px; height: {size}px"
	aria-hidden="true"
></span>

<style lang="postcss">
	@reference '../../../app.css';

	span {
		animation: spin 700ms linear infinite;
	}

	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		span {
			animation: none;
		}
	}
</style>
