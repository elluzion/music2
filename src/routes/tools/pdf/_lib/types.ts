export type SourceKind = 'pdf' | 'image' | 'text';

export type ItemStatus = 'probing' | 'ready' | 'error';

export type PageSizeId = 'fit' | 'a4' | 'letter';

export type Matte = '#ffffff' | '#ede7e4' | '#0d0d0f';

export interface PdfSettings {
	pageSize: PageSizeId;
	/** JPEG quality (1–100) for images that have to be re-encoded. */
	quality: number;
	/** Longest edge in pixels after re-encoding; 0 keeps the original size. */
	maxEdge: number;
	matte: Matte;
	title: string;
}

export const DEFAULT_SETTINGS: PdfSettings = {
	pageSize: 'fit',
	quality: 85,
	maxEdge: 0,
	matte: '#ffffff',
	title: ''
};

export interface PdfSourceItem {
	id: string;
	file: File;
	name: string;
	size: number;
	kind: SourceKind;
	status: ItemStatus;
	/** Mono facts line, e.g. `PDF · 12 pages` or `PNG · 4032 × 3024`. */
	detail: string;
	error?: string;
	/** Page count for PDFs; text page counts are only known after building. */
	pages?: number;
	width?: number;
	height?: number;
	/** Extra rotation in degrees (0, 90, 180, 270). Text items stay at 0. */
	rotation: number;
	thumbUrl?: string;
}

export interface BuildResult {
	blob: Blob;
	url: string;
	fileName: string;
	pages: number;
	size: number;
}

export interface BuildProgress {
	done: number;
	total: number;
	currentName: string;
}

export interface RenderedImage {
	/** Encoded bytes plus the format pdf-lib can embed directly. */
	bytes: Uint8Array;
	format: 'jpeg' | 'png';
	width: number;
	height: number;
}
