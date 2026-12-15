import { zip } from 'fflate';

export type ZipEntry = {
	name: string;
	blob: Blob;
};

/** Bundles the finished exports. Images are already compressed, so they are stored. */
export async function makeZip(entries: ZipEntry[]): Promise<Blob> {
	const files: Record<string, Uint8Array> = Object.create(null);

	await Promise.all(
		entries.map(async (entry) => {
			files[entry.name] = new Uint8Array(await entry.blob.arrayBuffer());
		})
	);

	return new Promise<Blob>((resolve, reject) => {
		zip(files, { level: 0 }, (error, data) => {
			if (error) reject(error);
			else resolve(new Blob([data], { type: 'application/zip' }));
		});
	});
}

export function uniqueName(name: string, used: Set<string>) {
	if (!used.has(name)) {
		used.add(name);
		return name;
	}

	const match = /^(.*?)(\.[^.]+)$/.exec(name);
	const base = match?.[1] ?? name;
	const extension = match?.[2] ?? '';

	for (let index = 2; index < 1000; index += 1) {
		const candidate = `${base}-${index}${extension}`;
		if (!used.has(candidate)) {
			used.add(candidate);
			return candidate;
		}
	}

	return `${base}-${Date.now()}${extension}`;
}
