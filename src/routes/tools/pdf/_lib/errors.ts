/** Turns library and browser errors into sentences a person can act on. */
export function friendlyPdfError(error: unknown): string {
	const message = error instanceof Error ? error.message : String(error);

	if (/encrypt|password/i.test(message)) {
		return 'This PDF is password-protected. Remove the password first — a protected file cannot be opened in the browser.';
	}

	if (/heic decode failed/i.test(message)) {
		return 'This HEIC file could not be decoded. Its compression variant may not be supported.';
	}

	if (/tiff decode failed/i.test(message)) {
		return 'This TIFF file could not be decoded. Its compression or bit depth may not be supported.';
	}

	if (/memory|allocation|array buffer|too large/i.test(message)) {
		return 'This file needs more memory than the browser can give it. Try a smaller file.';
	}

	if (
		/failed to parse|parse document|xref|corrupt|invalid pdf|no pdf header|header|catalog|evaluating|is not an object|cannot read propert|reading 'pages'/i.test(
			message
		)
	) {
		return 'This PDF could not be read. It may be corrupted or incomplete.';
	}

	if (/decode|bitmap|unsupported|canvas|image/i.test(message)) {
		return 'This file could not be decoded as an image. JPG, PNG, WebP, AVIF, HEIC, TIFF and SVG are supported.';
	}

	if (/encode|winansi|font/i.test(message)) {
		return 'A character in this text cannot be typeset. Try saving it as plain UTF-8 text first.';
	}

	return message || 'Something went wrong while building this PDF.';
}
