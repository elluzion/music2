// See https://kit.svelte.dev/docs/types#app
// for information about these interfaces
declare global {
	/** Replaced at build time from package.json. */
	const __APP_VERSION__: string;
	/** Replaced at build time with the short git commit hash. */
	const __APP_COMMIT__: string;

	namespace App {
		// interface Error {}
		interface Locals {
			/** Set by hooks.server.ts for authenticated requests under `/admin`. */
			admin: { exp: number } | null;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
