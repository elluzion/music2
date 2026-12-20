import { PDFDocument } from 'pdf-lib';
import { MAX_PAGES_PER_PDF } from './formats.js';

export interface PdfProbe {
	pages: number;
}

/**
 * Reads a source PDF just far enough to report its pages. Loading here means
 * encrypted or damaged files fail when they are added — with a reason —
 * instead of halfway through a build.
 */
export class PdfSourceReader {
	static async probe(file: File): Promise<PdfProbe> {
		const document = await this.load(file);
		const pages = document.getPageCount();

		if (pages === 0) throw new Error('This PDF has no pages.');
		if (pages > MAX_PAGES_PER_PDF) {
			throw new Error(`This PDF has ${pages} pages; at most ${MAX_PAGES_PER_PDF} from one file can be combined.`);
		}

		// pdf-lib's parser is forgiving; a file that loads can still have
		// unusable pages, so every page must report a finite size.
		for (const page of document.getPages()) {
			const { width, height } = page.getSize();
			if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
				throw new Error('This PDF has a page with no usable size. It may be corrupted.');
			}
		}

		return { pages };
	}

	static async load(file: File): Promise<PDFDocument> {
		const bytes = new Uint8Array(await file.arrayBuffer());
		return PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
	}
}
