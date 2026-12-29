import { PDFDocument, degrees, rgb, type PDFPage } from 'pdf-lib';
import { MAX_FIT_PAGE_EDGE, PAGE_SIZES } from './formats.js';
import { TextPageRenderer } from './text-renderer.js';
import type { PdfSettings, RenderedImage } from './types.js';

/**
 * Owns the output document. PDF sources are copied page-by-page so fonts,
 * vectors, and links survive; images and text become new pages. In `fit` mode
 * every source keeps its own page size, while `a4`/`letter` normalize each
 * page onto that sheet with the matte as its background.
 */
export class PdfAssembler {
	private readonly document: PDFDocument;
	private readonly textRenderer = new TextPageRenderer();

	private constructor(document: PDFDocument) {
		this.document = document;
	}

	static async create(): Promise<PdfAssembler> {
		return new PdfAssembler(await PDFDocument.create());
	}

	get pageCount() {
		return this.document.getPageCount();
	}

	async addPdf(source: PDFDocument, rotation: number, settings: PdfSettings) {
		const indices = source.getPageIndices();
		const copied = await this.document.copyPages(source, indices);

		for (const page of copied) {
			const totalRotation = (page.getRotation().angle + rotation) % 360;
			page.setRotation(degrees(totalRotation));

			if (settings.pageSize === 'fit') {
				this.document.addPage(page);
			} else {
				await this.addNormalizedPage(page, totalRotation, settings);
			}
		}
	}

	async addImage(image: RenderedImage, settings: PdfSettings) {
		const embedded =
			image.format === 'png' ? await this.document.embedPng(image.bytes) : await this.document.embedJpg(image.bytes);

		if (settings.pageSize === 'fit') {
			const scale = Math.min(1, MAX_FIT_PAGE_EDGE / Math.max(embedded.width, embedded.height));
			const page = this.document.addPage([embedded.width * scale, embedded.height * scale]);
			// Transparent images (for example PNGs embedded byte-for-byte) still
			// need the configured matte behind them on fit-mode pages.
			this.fillMatte(page, settings);
			page.drawImage(embedded, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
			return;
		}

		const page = this.document.addPage(this.sheetSize(settings));
		this.fillMatte(page, settings);
		this.drawContained(page, embedded.width, embedded.height, (x, y, width, height) =>
			page.drawImage(embedded, { x, y, width, height })
		);
	}

	async addText(file: File, settings: PdfSettings, isCancelled: () => boolean): Promise<number> {
		return this.textRenderer.renderInto(this.document, file, settings, isCancelled);
	}

	/** Removes pages added after `pageCount`, rolling back a source that failed mid-build. */
	truncate(pageCount: number) {
		while (this.pageCount > pageCount) this.document.removePage(this.pageCount - 1);
	}

	setMetadata(title: string) {
		this.document.setTitle(title);
		this.document.setAuthor('Elluzion');
		this.document.setCreator('Elluzion PDF builder');
		this.document.setProducer('Elluzion PDF builder');
	}

	async save(): Promise<Uint8Array<ArrayBuffer>> {
		const bytes = await this.document.save({ useObjectStreams: true });
		return bytes as unknown as Uint8Array<ArrayBuffer>;
	}

	private async addNormalizedPage(sourcePage: PDFPage, totalRotation: number, settings: PdfSettings) {
		const [sheetWidth, sheetHeight] = this.sheetSize(settings);

		// pdf-lib's `getSize()` reads the MediaBox and ignores `/Rotate`, and its
		// page embedder drops `/Rotate` too. So the effective size swaps for a
		// quarter-turned page, and the turn is baked into the embedded page's
		// transformation matrix instead.
		const quarterTurned = totalRotation % 180 !== 0;
		const sourceWidth = quarterTurned ? sourcePage.getHeight() : sourcePage.getWidth();
		const sourceHeight = quarterTurned ? sourcePage.getWidth() : sourcePage.getHeight();
		const scale = Math.min(sheetWidth / sourceWidth, sheetHeight / sourceHeight);
		const x = (sheetWidth - sourceWidth * scale) / 2;
		const y = (sheetHeight - sourceHeight * scale) / 2;

		const boxWidth = sourcePage.getWidth();
		const boxHeight = sourcePage.getHeight();
		// Embed before adding the sheet so a failed embed leaves no blank page.
		const embedded =
			totalRotation === 0
				? await this.document.embedPage(sourcePage)
				: await this.document.embedPage(
						sourcePage,
						{ left: 0, bottom: 0, right: boxWidth, top: boxHeight },
						rotationMatrix(totalRotation, boxWidth, boxHeight)
					);

		const page = this.document.addPage([sheetWidth, sheetHeight]);
		this.fillMatte(page, settings);

		if (totalRotation === 0) {
			page.drawPage(embedded, { x, y, width: sourceWidth * scale, height: sourceHeight * scale });
			return;
		}

		// `drawPage` scales by the MediaBox size; with the rotation matrix the
		// painted extent still lands at sourceWidth×sourceHeight times `scale`.
		page.drawPage(embedded, { x, y, width: boxWidth * scale, height: boxHeight * scale });
	}

	private drawContained(
		page: PDFPage,
		contentWidth: number,
		contentHeight: number,
		draw: (x: number, y: number, width: number, height: number) => void
	) {
		const pageWidth = page.getWidth();
		const pageHeight = page.getHeight();
		const scale = Math.min(pageWidth / contentWidth, pageHeight / contentHeight);
		const width = contentWidth * scale;
		const height = contentHeight * scale;
		draw((pageWidth - width) / 2, (pageHeight - height) / 2, width, height);
	}

	private sheetSize(settings: PdfSettings): [number, number] {
		const sheet = PAGE_SIZES[settings.pageSize === 'letter' ? 'letter' : 'a4'];
		return [sheet.width, sheet.height];
	}

	private fillMatte(page: PDFPage, settings: PdfSettings) {
		const { r, g, b } = hexToRgb(settings.matte);
		page.drawRectangle({ x: 0, y: 0, width: page.getWidth(), height: page.getHeight(), color: rgb(r, g, b) });
	}
}

/**
 * Matrix [a b c d e f] rotating a `width`×`height` box clockwise by `angle`
 * into the positive quadrant, as a viewer would show `/Rotate angle`.
 */
function rotationMatrix(
	angle: number,
	width: number,
	height: number
): [number, number, number, number, number, number] {
	switch (((angle % 360) + 360) % 360) {
		case 90:
			return [0, -1, 1, 0, 0, width];
		case 180:
			return [-1, 0, 0, -1, width, height];
		case 270:
			return [0, 1, -1, 0, height, 0];
		default:
			return [1, 0, 0, 1, 0, 0];
	}
}

function hexToRgb(hex: string) {
	const value = parseInt(hex.slice(1), 16);
	return { r: ((value >> 16) & 0xff) / 255, g: ((value >> 8) & 0xff) / 255, b: (value & 0xff) / 255 };
}
