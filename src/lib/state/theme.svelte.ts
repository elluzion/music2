import { browser } from '$app/env';

const STORAGE_KEY = 'theme';

/**
 * Global theme state. The `dark` class on <html> stays the source of truth, so
 * the pre-paint script in app.html and the CSS keep working; this mirrors it
 * for Svelte and applies changes from one place.
 */
class Theme {
	isDark = $state(false);

	constructor() {
		if (browser) {
			this.isDark = document.documentElement.classList.contains('dark');
		}
	}

	get mode(): 'light' | 'dark' {
		return this.isDark ? 'dark' : 'light';
	}

	set(dark: boolean) {
		this.isDark = dark;

		if (!browser) return;

		document.documentElement.classList.toggle('dark', dark);

		try {
			localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
		} catch {
			// Storage can be unavailable (private mode). The class alone still works.
		}
	}

	toggle() {
		this.set(!this.isDark);
	}
}

export const theme = new Theme();
