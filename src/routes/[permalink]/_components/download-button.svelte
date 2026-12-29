<script lang="ts">
	import Button from '#components/common/button.svelte';
	import DropdownMenu from '#components/common/dropdown-menu.svelte';
	import type { DownloadLink } from '#lib/types/song.js';
	import IconDownload from '@tabler/icons-svelte/icons/download';

	interface Props {
		links: DownloadLink[];
	}

	let { links }: Props = $props();

	let items = $derived(
		links.map((link) => ({
			label: link.edit,
			href: link.url,
			target: '_blank',
			trailing: link.format
		}))
	);

	function openLink(url: string) {
		window.open(url, '_blank', 'noopener,noreferrer');
	}
</script>

{#if links.length > 1}
	<DropdownMenu label="Download" icon={IconDownload} {items} rounded class="h-10! px-3!" />
{:else if links.length === 1}
	<Button
		variant="primary"
		rounded
		class="flex h-10! items-center justify-center gap-2 px-3!"
		hoverAnim
		onclick={() => openLink(links[0].url)}
	>
		<IconDownload size={16} />
		Download
	</Button>
{/if}
