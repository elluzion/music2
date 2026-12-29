export function isSvgFile(file: File) {
	return file.type === 'image/svg+xml' || /\.svg$/i.test(file.name);
}

/** Intrinsic SVG size in pixels: explicit dimensions win, then the viewBox aspect. */
export function svgSize(text: string) {
	const tag = /<svg\b[^>]*>/i.exec(text)?.[0] ?? '';
	const px = (name: string) => {
		const match = new RegExp(`${name}\\s*=\\s*["']?([0-9]*\\.?[0-9]+)`).exec(tag);
		return match ? parseFloat(match[1]) : undefined;
	};

	const width = px('width');
	const height = px('height');
	if (width && height) return { width: Math.round(width), height: Math.round(height) };

	const viewBox = /viewBox\s*=\s*["']\s*([0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)[\s,]+([0-9.]+)/.exec(tag);
	if (viewBox) {
		const boxWidth = parseFloat(viewBox[3]);
		const boxHeight = parseFloat(viewBox[4]);
		const longEdge = 1920;
		const scale = longEdge / Math.max(boxWidth, boxHeight);
		return {
			width: Math.max(1, Math.round(boxWidth * scale)),
			height: Math.max(1, Math.round(boxHeight * scale))
		};
	}

	return { width: 1920, height: 1080 };
}

/** Rasterizes an SVG at the size its width/height or viewBox declares. */
export async function decodeSvg(file: File): Promise<ImageBitmap> {
	const size = svgSize(await file.text());
	const url = URL.createObjectURL(file);
	const image = new Image();
	image.decoding = 'async';

	try {
		image.src = url;
		await image.decode();

		const canvas = new OffscreenCanvas(size.width, size.height);
		const context = canvas.getContext('2d');
		if (!context) throw new Error('Canvas is unavailable.');

		context.drawImage(image, 0, 0, size.width, size.height);
		return canvas.transferToImageBitmap();
	} finally {
		URL.revokeObjectURL(url);
	}
}
