import { PDFDocument } from 'pdf-lib';
import { friendlyPdfError } from './errors.js';
import { ImagePageRenderer } from './image-renderer.js';
import { PdfAssembler } from './pdf-assembler.js';
import { PdfSourceReader } from './pdf-source.js';
import type { BuildProgress, PdfSettings, PdfSourceItem } from './types.js';

export class BuildCancelledError extends Error {
	constructor() {
		super('Build cancelled.');
		this.name = 'BuildCancelledError';
	}
}

interface BuildHooks {
	isCancelled: () => boolean;
	onProgress: (progress: BuildProgress) => void;
}

export interface BuildOutcome {
	bytes: Uint8Array<ArrayBuffer>;
	pages: number;
	/** One line per file that could not be read and was left out. */
	skipped: string[];
}

/**
 * Orchestrates one build: each item is rendered in list order by the renderer
 * for its kind, progress is reported between items, and the UI gets a chance
 * to breathe so the page stays responsive on large documents. A file that
 * fails mid-build is skipped and reported; the rest still become a document.
 */
export class PdfBuilder {
	private readonly imageRenderer = new ImagePageRenderer();

	async build(items: PdfSourceItem[], settings: PdfSettings, hooks: BuildHooks): Promise<BuildOutcome> {
		const assembler = await PdfAssembler.create();
		const usable = items.filter((item) => item.status !== 'error');
		const skipped: string[] = [];

		for (const [index, item] of usable.entries()) {
			if (hooks.isCancelled()) throw new BuildCancelledError();

			const pagesBefore = assembler.pageCount;

			try {
				if (item.kind === 'pdf') {
					const source = await PdfSourceReader.load(item.file);
					await assembler.addPdf(source, item.rotation, settings);
				} else if (item.kind === 'image') {
					const image = await this.imageRenderer.render(item.file, item.rotation, settings);
					await assembler.addImage(image, settings);
				} else {
					await assembler.addText(item.file, settings, hooks.isCancelled);
				}
			} catch (error) {
				if (error instanceof BuildCancelledError || hooks.isCancelled()) throw new BuildCancelledError();
				assembler.truncate(pagesBefore);
				skipped.push(`"${item.name}": ${friendlyPdfError(error)}`);
			}

			hooks.onProgress({ done: index + 1, total: usable.length, currentName: item.name });
			await yieldToUi();
		}

		if (assembler.pageCount === 0) {
			throw new Error(skipped[0] ?? 'No readable files — nothing to build.');
		}

		assembler.setMetadata(settings.title.trim() || baseName(items[0]?.name ?? 'document'));
		const bytes = await assembler.save();

		// A document that does not reload with the expected pages cannot be
		// trusted, even if `save()` itself did not throw.
		const reloaded = await PDFDocument.load(bytes, { ignoreEncryption: false, updateMetadata: false });
		if (reloaded.getPageCount() !== assembler.pageCount) {
			throw new Error('The finished PDF did not check out. Please try again with fewer files.');
		}

		return { bytes, pages: assembler.pageCount, skipped };
	}

	dispose() {
		this.imageRenderer.dispose();
	}
}

function baseName(name: string) {
	return name.replace(/\.[^.]+$/, '') || 'Untitled document';
}

function yieldToUi() {
	return new Promise((resolve) => setTimeout(resolve, 0));
}
