import type { ImageJob } from './types.js';

export function friendlyError(error: unknown, job: ImageJob) {
	const message = error instanceof Error ? error.message : String(error);

	if (/memory|allocation|array buffer|too large/i.test(message)) {
		return 'This image needs more memory than the browser can give it. Try a smaller file.';
	}

	// `decodeRaw` prefixes its own failures, so only those blame the file.
	if (job.isRaw && /raw decode failed/i.test(message)) {
		return 'This RAW file could not be decoded. The format or compression variant may not be supported.';
	}

	if (/heic decode failed/i.test(message)) {
		return 'This HEIC file could not be decoded. The compression variant may not be supported.';
	}

	if (/tiff decode failed/i.test(message)) {
		return 'This TIFF file could not be decoded. Its compression or bit depth may not be supported.';
	}

	if (/decode|bitmap|source|unsupported/i.test(message)) {
		return 'This file could not be decoded. Try JPG, PNG, WebP, AVIF, HEIC, TIFF or a supported RAW.';
	}

	return message || 'Something went wrong while converting this image.';
}
