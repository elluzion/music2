<script lang="ts">
	import IconCheck from '@tabler/icons-svelte/icons/check';
	import IconPlus from '@tabler/icons-svelte/icons/plus';
	import IconX from '@tabler/icons-svelte/icons/x';
	import { untrack } from 'svelte';
	import FormActions from '../../_components/form-actions.svelte';
	import {
		errorClass,
		fieldClass,
		headingClass,
		iconButtonClass,
		labelClass,
		secondaryButtonClass,
		sectionClass,
		sectionHeadingClass
	} from '../../_lib/ui.js';
	import type { AdminSocialValues } from '#types/admin.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	const platforms = ['spotify', 'apple-music', 'soundcloud', 'youtube', 'instagram'] as const;
	const platformLabels: Record<string, string> = {
		spotify: 'Spotify',
		'apple-music': 'Apple Music',
		soundcloud: 'SoundCloud',
		youtube: 'YouTube',
		instagram: 'Instagram'
	};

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
	<title>Settings | Admin | Elluzion</title>
</svelte:head>

<h1 class={headingClass}>Site settings</h1>

{#if data.saved && !form}
	<p class="flex items-center gap-2 rounded-2xl bg-surface p-3 text-sm text-onSurface" role="status">
		<IconCheck size={16} class="shrink-0 text-onSurface/75" />
		Settings saved.
	</p>
{/if}

<form method="POST" class="flex flex-col gap-4">
	{#if errors._form}
		<p class="rounded-2xl bg-surface p-3 text-sm text-onSurface ring-1 ring-primary/30" role="alert">
			{errors._form}
		</p>
	{/if}

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Playlist</h2>
		<label class="flex flex-col gap-1.5">
			<span class={labelClass}>Playlist URL</span>
			<input
				name="playlistUrl"
				type="url"
				bind:value={playlistUrl}
				required
				class={fieldClass}
				aria-invalid={errors.playlistUrl ? 'true' : undefined}
				aria-describedby={errors.playlistUrl ? 'playlist-url-error' : undefined}
			/>
			{#if errors.playlistUrl}
				<p id="playlist-url-error" class={errorClass} role="alert">{errors.playlistUrl}</p>
			{/if}
		</label>
	</section>

	<section class={sectionClass}>
		<h2 class={sectionHeadingClass}>Social profiles</h2>
		{#each socials as _social, index (index)}
			<div class="flex flex-col gap-2">
				<div class="flex flex-wrap items-center gap-2">
					<select
						name="socialPlatform"
						bind:value={socials[index].platform}
						aria-label="Platform {index + 1}"
						aria-invalid={errors[`socials.${index}.platform`] ? 'true' : undefined}
						aria-describedby={errors[`socials.${index}.platform`] ? `social-platform-${index}-error` : undefined}
						class="{fieldClass} flex-1 sm:order-1 sm:w-40 sm:flex-none!"
					>
						{#each platforms as platform (platform)}
							<option value={platform}>{platformLabels[platform] ?? platform}</option>
						{/each}
					</select>
					<button
						type="button"
						class="{iconButtonClass} sm:order-3"
						aria-label="Remove profile"
						onclick={() => removeSocial(index)}
					>
						<IconX size={16} />
					</button>
					<input
						name="socialHref"
						type="url"
						bind:value={socials[index].href}
						placeholder="https://…"
						aria-label="Profile URL {index + 1}"
						aria-invalid={errors[`socials.${index}.href`] ? 'true' : undefined}
						aria-describedby={errors[`socials.${index}.href`] ? `social-href-${index}-error` : undefined}
						class="{fieldClass} order-last basis-full sm:order-2 sm:flex-1 sm:basis-0"
					/>
				</div>
				{#if errors[`socials.${index}.platform`]}
					<p id="social-platform-{index}-error" class={errorClass} role="alert">
						{errors[`socials.${index}.platform`]}
					</p>
				{/if}
				{#if errors[`socials.${index}.href`]}
					<p id="social-href-{index}-error" class={errorClass} role="alert">
						{errors[`socials.${index}.href`]}
					</p>
				{/if}
			</div>
		{/each}
		<button type="button" class="{secondaryButtonClass} w-max" onclick={addSocial}>
			<IconPlus size={16} />
			Add profile
		</button>
	</section>

	<FormActions label="Save settings" />
</form>
