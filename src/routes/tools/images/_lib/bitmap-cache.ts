/** LRU cache of decoded source bitmaps, capped by total bytes. */
export class BitmapCache {
	private entries = new Map<string, { bitmap: ImageBitmap; bytes: number }>();
	private bytes = 0;
	private readonly budget: number;

	constructor(budget: number) {
		this.budget = budget;
	}

	remember(id: string, bitmap: ImageBitmap) {
		const existing = this.entries.get(id);
		if (existing) {
			existing.bitmap.close();
			this.bytes -= existing.bytes;
			this.entries.delete(id);
		}

		const bytes = bitmap.width * bitmap.height * 4;
		this.entries.set(id, { bitmap, bytes });
		this.bytes += bytes;

		while (this.bytes > this.budget && this.entries.size > 1) {
			const oldest = this.entries.keys().next().value;
			if (!oldest || oldest === id) break;
			this.forget(oldest);
		}
	}

	recall(id: string) {
		const entry = this.entries.get(id);
		if (!entry) return undefined;

		this.entries.delete(id);
		this.entries.set(id, entry);
		return entry;
	}

	forget(id: string) {
		const entry = this.entries.get(id);
		if (!entry) return;
		entry.bitmap.close();
		this.bytes -= entry.bytes;
		this.entries.delete(id);
	}
}
