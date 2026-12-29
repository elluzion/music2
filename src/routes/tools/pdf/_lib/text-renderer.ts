import { Encodings } from '@pdf-lib/standard-fonts';
import { StandardFonts, rgb, type PDFDocument, type PDFFont } from 'pdf-lib';
import { PAGE_SIZES } from './formats.js';
import type { PdfSettings } from './types.js';

const MARGIN = 48;
const FONT_SIZE = 10.5;
const LINE_HEIGHT = 15;

/** Friendly replacements for characters Helvetica (WinAnsi) cannot typeset. */
const REPLACEMENTS: Record<string, string> = {
	'\u2018': "'",
	'\u2019': "'",
	'\u201c': '"',
	'\u201d': '"',
	'\u2013': '-',
	'\u2014': '-',
	'\u2026': '...',
	'\u2022': '-',
	'\u00a0': ' ',
	'\t': '    '
};

/**
 * Typesets plain text (or Markdown/CSV source, as written) into paginated
 * pages. Words wrap at the margin using real font metrics, and characters the
 * standard font cannot encode degrade instead of failing the whole build.
 */
export class TextPageRenderer {
	async renderInto(
		document: PDFDocument,
		file: File,
		settings: PdfSettings,
		isCancelled: () => boolean
	): Promise<number> {
		const size = PAGE_SIZES[settings.pageSize === 'letter' ? 'letter' : 'a4'];
		const font = await document.embedFont(StandardFonts.Helvetica);
		const maxWidth = size.width - MARGIN * 2;
		const lines = wrapText(sanitize(await readText(file)), font, maxWidth);

		let pages = 0;
		let page = document.addPage([size.width, size.height]);
		pages += 1;
		let y = size.height - MARGIN - FONT_SIZE;

		for (const line of lines) {
			if (isCancelled()) throw new Error('Build cancelled.');

			if (y < MARGIN) {
				page = document.addPage([size.width, size.height]);
				pages += 1;
				y = size.height - MARGIN - FONT_SIZE;
			}

			if (line) page.drawText(line, { x: MARGIN, y, size: FONT_SIZE, font, color: rgb(0.1, 0.1, 0.1) });
			y -= LINE_HEIGHT;
		}

		return pages;
	}
}

/** Honors UTF-16 BOMs and falls back to Windows-1252 for legacy non-UTF-8 files. */
async function readText(file: File) {
	const bytes = new Uint8Array(await file.arrayBuffer());

	if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
	if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
	if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder().decode(bytes.slice(3));

	try {
		return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
	} catch {
		return new TextDecoder('windows-1252').decode(bytes);
	}
}

function sanitize(text: string) {
	return Array.from(text.replace(/\r\n?/g, '\n'))
		.map((char) => {
			if (char === '\n') return char;

			const replacement = REPLACEMENTS[char];
			if (replacement !== undefined) return replacement;

			const code = char.codePointAt(0) ?? 0;
			if (code < 0x20 || (code >= 0x7f && code <= 0x9f)) return '';
			return Encodings.WinAnsi.canEncodeUnicodeCodePoint(code) ? char : '';
		})
		.join('');
}

function wrapText(text: string, font: PDFFont, maxWidth: number): string[] {
	const lines: string[] = [];

	for (const paragraph of text.split('\n')) {
		if (!paragraph.trim()) {
			lines.push('');
			continue;
		}

		let current = '';
		for (const word of paragraph.split(/\s+/).filter(Boolean)) {
			for (const piece of hardBreak(word, font, maxWidth)) {
				const candidate = current ? `${current} ${piece}` : piece;
				if (font.widthOfTextAtSize(candidate, FONT_SIZE) <= maxWidth || !current) {
					current = candidate;
				} else {
					lines.push(current);
					current = piece;
				}
			}
		}
		if (current) lines.push(current);
	}

	return lines.length > 0 ? lines : [''];
}

/** Splits a word longer than a line into pieces that each fit. */
function hardBreak(word: string, font: PDFFont, maxWidth: number): string[] {
	if (font.widthOfTextAtSize(word, FONT_SIZE) <= maxWidth) return [word];

	const pieces: string[] = [];
	let piece = '';
	for (const char of word) {
		if (piece && font.widthOfTextAtSize(piece + char, FONT_SIZE) > maxWidth) {
			pieces.push(piece);
			piece = char;
		} else {
			piece += char;
		}
	}
	if (piece) pieces.push(piece);
	return pieces;
}
