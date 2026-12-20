export type Mode = 'convert' | 'compress' | 'resize';

export type OutputFormat = 'jpeg' | 'png' | 'webp' | 'avif';

/** `source` keeps the input format where it can be written, JPEG otherwise. */
export type FormatChoice = OutputFormat | 'source';

export type ResizeMode = 'none' | 'longest' | 'percent';

export type JobStatus = 'queued' | 'decoding' | 'encoding' | 'done' | 'stale' | 'error';

export type Settings = {
	format: FormatChoice;
	quality: number;
	targetMode: boolean;
	targetKb: number;
	resizeMode: ResizeMode;
	maxEdge: number;
	percent: number;
	rawHalfSize: boolean;
	cameraWb: boolean;
	matte: '#ffffff' | '#0d0d0f' | '#ede7e4';
};

export type SourceMeta = {
	width: number;
	height: number;
	camera?: string;
	lens?: string;
	iso?: number;
	shutter?: number;
	aperture?: number;
	focalLength?: number;
};

export type ImageJob = {
	id: string;
	file: File;
	name: string;
	size: number;
	extension: string;
	sourceFormat: string;
	isRaw: boolean;
	status: JobStatus;
	error?: string;
	width?: number;
	height?: number;
	outputWidth?: number;
	outputHeight?: number;
	outputSize?: number;
	outputFormat?: OutputFormat;
	outputBlob?: Blob;
	outputUrl?: string;
	beforeUrl?: string;
	thumbUrl?: string;
	hasAlpha?: boolean;
	meta?: SourceMeta;
	usedQuality?: number;
	targetMissed?: boolean;
};

export type EncodeRequest = {
	id: number;
	bitmap: ImageBitmap;
	format: OutputFormat;
	width: number;
	height: number;
	quality: number;
	/** When set, quality is searched to land at or below this size. */
	targetBytes?: number;
	matte: string;
};

export type EncodeResult = {
	blob: Blob;
	width: number;
	height: number;
	quality: number;
	targetMissed?: boolean;
};

export type EncodeResponse =
	| ({ id: number } & EncodeResult)
	| {
			id: number;
			error: string;
	  };

/** Formats the browser cannot reliably decode on its own. */
export type FallbackDecodeFormat = 'heif' | 'tiff';

export type FallbackDecodeRequest = {
	id: number;
	format: FallbackDecodeFormat;
	buffer: ArrayBuffer;
};

export type FallbackDecodeResponse =
	| {
			id: number;
			bitmap: ImageBitmap;
			width: number;
			height: number;
	  }
	| {
			id: number;
			error: string;
	  };
