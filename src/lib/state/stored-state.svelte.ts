import { browser } from '$app/env';

class StoredState<T> {
	value = $state<T>() as T;
	key = '';
	storage: Storage = localStorage;

	constructor(key: string, value: T, storage: 'local' | 'session' = 'local') {
		this.key = key;
		this.value = value;

		switch (storage) {
			case 'local':
				this.storage = localStorage;
				break;
			case 'session':
				this.storage = sessionStorage;
				break;
		}

		if (browser) {
			const item = this.storage.getItem(key);
			if (item) {
				try {
					this.value = this.deserialize(item);
				} catch {
					// Corrupt or legacy value (e.g. "undefined"), fall back to the default
					this.storage.removeItem(key);
				}
			}
		}

		$effect(() => {
			if (this.value === undefined) return;
			this.storage.setItem(this.key, this.serialize(this.value));
		});
	}

	serialize(value: T): string {
		return JSON.stringify(value);
	}

	deserialize(item: string): T {
		return JSON.parse(item);
	}
}

/**
 * Creates a reactive state that persists to local storage.
 * @param key The key to store in local storage.
 * @param initialValue The initial value of the state.
 * @returns A reactive state.
 */
export function storedState<T>(key: string, initialValue: T, storage?: 'local' | 'session') {
	return new StoredState(key, initialValue, storage);
}
