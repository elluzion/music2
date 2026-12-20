declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
	export interface HeifImageHandle {
		get_width(): number;
		get_height(): number;
		is_primary(): boolean;
		display(
			target: { data: Uint8ClampedArray; width: number; height: number },
			callback: (output: { data: Uint8ClampedArray; width: number; height: number } | null) => void
		): void;
		free(): void;
	}

	export interface HeifDecoderHandle {
		decode(data: Uint8Array): HeifImageHandle[];
	}

	export interface LibHeif {
		HeifDecoder: new () => HeifDecoderHandle;
	}

	export default function loadLibHeif(options?: Record<string, unknown>): Promise<LibHeif> | LibHeif;
}

declare module 'pako' {
	interface Pako {
		inflate(input: Uint8Array): Uint8Array;
		inflateRaw(input: Uint8Array): Uint8Array;
		ungzip(input: Uint8Array): Uint8Array;
	}

	const pako: Pako;
	export default pako;
}

declare module 'utif' {
	export interface UtifIfd {
		[key: string]: unknown;
		t256?: unknown;
		t257?: unknown;
		t274?: unknown;
		width?: number;
		height?: number;
		data?: Uint8Array;
		subIFD?: UtifIfd[];
	}

	interface Utif {
		decode(buffer: ArrayBuffer): UtifIfd[];
		decodeImage(buffer: ArrayBuffer, ifd: UtifIfd, ifds?: UtifIfd[]): void;
		toRGBA8(ifd: UtifIfd): Uint8Array;
	}

	const UTIF: Utif;
	export default UTIF;
}
