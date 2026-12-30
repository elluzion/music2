<script lang="ts">
	import Button from '#components/common/button.svelte';
	import IconAlertTriangle from '@tabler/icons-svelte/icons/alert-triangle';
	import { fieldClass, headingClass, labelClass, primaryButtonClass } from '../_lib/ui.js';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head>
	<title>Admin login | Elluzion</title>
</svelte:head>

<section class="mx-auto flex w-full max-w-sm flex-col gap-4 py-6">
	<h1 class={headingClass}>Admin login</h1>

	{#if !data.configured}
		<div class="flex flex-col gap-3 rounded-2xl bg-surface p-4 ring-1 ring-primary/30">
			<p class="flex items-start gap-2 font-medium text-onSurface">
				<IconAlertTriangle size={18} class="mt-0.5 shrink-0 text-primary" />
				Admin is locked until it is configured.
			</p>
			<p class="text-sm text-onSurface/75">Missing server environment variables:</p>
			<code class="block overflow-x-auto rounded-lg bg-surfaceVariant px-3 py-2 font-mono text-xs text-onSurface">
				{data.missing.join(', ')}
			</code>
			<p class="text-sm leading-relaxed text-onSurface/75">Generate a password hash with</p>
			<code class="block overflow-x-auto rounded-lg bg-surfaceVariant px-3 py-2 font-mono text-xs text-onSurface">
				bun run hash-password &lt;password&gt;
			</code>
			<p class="text-sm leading-relaxed text-onSurface/75">
				Then set <code class="font-mono text-xs text-onSurface">ADMIN_PASSWORD_HASH</code> and
				<code class="font-mono text-xs text-onSurface">SESSION_SECRET</code> on the server (for example the output of
				<code class="font-mono text-xs text-onSurface">openssl rand -hex 32</code>). The public site keeps working
				without them.
			</p>
		</div>
	{:else}
		<form method="POST" class="flex flex-col gap-4 rounded-2xl bg-surface p-4">
			<input type="hidden" name="next" value={data.next} />
			<label class="flex flex-col gap-1.5">
				<span class={labelClass}>Password</span>
				<input
					type="password"
					name="password"
					required
					autocomplete="current-password"
					class="{fieldClass} min-h-12!"
					aria-invalid={form?.message ? 'true' : undefined}
					aria-describedby={form?.message ? 'login-error' : undefined}
				/>
			</label>
			{#if form?.message}
				<p
					id="login-error"
					class="flex items-start gap-2 rounded-lg bg-surfaceVariant p-3 text-sm text-onSurface"
					role="alert"
				>
					<IconAlertTriangle size={16} class="mt-0.5 shrink-0 text-primary" />
					<span>{form.message}</span>
				</p>
			{/if}
			<Button type="submit" class="{primaryButtonClass} h-12 w-full">Log in</Button>
		</form>
	{/if}
</section>
