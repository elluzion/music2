<script lang="ts">
	import Button from '#components/common/button.svelte';
	import { untrack } from 'svelte';
	import type { AdminSocialValues } from '#types/admin.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const platforms = ['spotify', 'apple-music', 'soundcloud', 'youtube', 'instagram'];
	const inputClass =
		'min-h-11 min-w-0 flex-1 rounded-lg bg-surfaceVariant px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60';

	const initial = untrack(() => ({
		playlistUrl: form?.values?.playlistUrl ?? data.values.playlistUrl,
		socials: form?.values?.socials ?? data.values.socials
	}));

	let playlistUrl = $state(initial.playlistUrl);
	let socials = $state<AdminSocialValues[]>(initial.socials.map((social) => ({ ...social })));
	const errors: Record<string, string> = $derived(form?.errors ?? {});

	function addSocial() {
		socials.push({ platform: 'spotify', href: '' });
	}

	function removeSocial(index: number) {
		socials.splice(index, 1);
	}
</script>

<svelte:head>
	<title>Site settings | Admin | Elluzion</title>
</svelte:head>

<h1 class="text-3xl!">Site settings</h1>

{#if data.saved && !form}
	<p class="rounded-xl bg-surface p-3 text-sm" role="status">Settings saved.</p>
{/if}

<form method="POST" class="flex flex-col gap-4">
	{#if errors._form}
		<p class="rounded-xl bg-surface p-3 text-onSurface ring-1 ring-primary/30" role="alert">{errors._form}</p>
	{/if}

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Playlist</h2>
		<label class="flex flex-col gap-1">
			<span class="font-mono text-xs font-bold text-secondary uppercase">Playlist URL</span>
			<input name="playlistUrl" type="url" bind:value={playlistUrl} required class={inputClass} />
			{#if errors.playlistUrl}<p class="text-xs font-medium text-primary" role="alert">{errors.playlistUrl}</p>{/if}
		</label>
	</section>

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<h2 class="text-xl!">Social profiles</h2>
		{#each socials as _social, index (index)}
			<div class="flex flex-col gap-1">
				<div class="flex items-center gap-2">
					<select
						name="socialPlatform"
						bind:value={socials[index].platform}
						aria-label="Platform {index + 1}"
						class="min-h-11 rounded-lg bg-surfaceVariant px-3 py-2 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
					>
						{#each platforms as platform (platform)}
							<option value={platform}>{platform}</option>
						{/each}
					</select>
					<input
						name="socialHref"
						type="url"
						bind:value={socials[index].href}
						placeholder="https://…"
						aria-label="Profile URL {index + 1}"
						class={inputClass}
					/>
					<button
						type="button"
						class="h-10 w-10 shrink-0 cursor-pointer rounded-lg bg-surfaceVariant text-onSurface"
						aria-label="Remove profile"
						onclick={() => removeSocial(index)}
					>
						×
					</button>
				</div>
				{#if errors[`socials.${index}.platform`]}
					<p class="text-xs font-medium text-primary" role="alert">{errors[`socials.${index}.platform`]}</p>
				{/if}
				{#if errors[`socials.${index}.href`]}
					<p class="text-xs font-medium text-primary" role="alert">{errors[`socials.${index}.href`]}</p>
				{/if}
			</div>
		{/each}
		<button
			type="button"
			class="h-10 w-max cursor-pointer rounded-lg bg-surfaceVariant px-3 text-sm font-medium text-onSurface"
			onclick={addSocial}
		>
			Add profile
		</button>
	</section>

	<div class="flex items-center gap-3">
		<Button type="submit" class="h-12">Save settings</Button>
		<a href="/admin" class="text-sm text-secondary underline-offset-2 hover:underline">Cancel</a>
	</div>
</form>
