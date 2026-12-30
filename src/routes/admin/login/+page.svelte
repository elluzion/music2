<script lang="ts">
	import Button from '#components/common/button.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<section class="flex max-w-sm flex-col gap-4 py-8">
	<h1 class="text-3xl!">Admin login</h1>

	{#if !data.configured}
		<div class="flex flex-col gap-2 rounded-2xl bg-surface p-4 ring-1 ring-primary/30">
			<p class="font-medium text-onSurface">Admin is locked until it is configured.</p>
			<p>
				Missing server environment variables:
				<code class="font-mono text-xs text-onSurface">{data.missing.join(', ')}</code>
			</p>
			<p>
				Generate a password hash with <code class="font-mono text-xs text-onSurface"
					>bun scripts/hash-password.ts &lt;password&gt;</code
				>
				and set <code class="font-mono text-xs text-onSurface">ADMIN_PASSWORD_HASH</code> and
				<code class="font-mono text-xs text-onSurface">SESSION_SECRET</code> (e.g.
				<code class="font-mono text-xs text-onSurface">openssl rand -hex 32</code>).
			</p>
		</div>
	{:else}
		<form method="POST" class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
			<input type="hidden" name="next" value={data.next} />
			<label class="flex flex-col gap-1">
				<span class="font-mono text-xs font-bold text-secondary uppercase">Password</span>
				<input
					type="password"
					name="password"
					required
					autocomplete="current-password"
					class="h-12 rounded-lg bg-surfaceVariant px-3 text-onSurface outline-none focus:ring-2 focus:ring-primary/60"
				/>
			</label>
			{#if form?.message}
				<p class="rounded-lg bg-surfaceVariant p-3 text-onSurface" role="alert">{form.message}</p>
			{/if}
			<Button type="submit" class="h-12 w-full">Log in</Button>
		</form>
	{/if}
</section>
