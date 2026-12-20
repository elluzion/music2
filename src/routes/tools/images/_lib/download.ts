import { isHandheld } from './capabilities.js';

/** A phone puts a shared image into Photos; a blob download only lands in Files, if at all. */
export async function saveFile(blob: Blob, name: string) {
	const file = new File([blob], name, { type: blob.type });

	if (isHandheld && navigator.canShare?.({ files: [file] })) {
		try {
			await navigator.share({ files: [file] });
			return;
		} catch (error) {
			if (error instanceof DOMException && error.name === 'AbortError') return;
		}
	}

	triggerDownload(blob, name);
}

function triggerDownload(blob: Blob, name: string) {
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement('a');
	anchor.href = url;
	anchor.download = name;
	anchor.click();
	setTimeout(() => URL.revokeObjectURL(url), 1500);
}
