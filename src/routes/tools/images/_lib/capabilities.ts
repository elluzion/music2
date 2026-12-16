/** Phones and tablets: touch input, less memory, no drag and drop. */
export const isHandheld = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/**
 * WebKit has no WebP encoder and silently returns a PNG from a canvas, so the
 * format is probed instead of assumed.
 */
export function canEncodeWebp() {
	if (typeof document === 'undefined') return true;

	const canvas = document.createElement('canvas');
	canvas.width = 1;
	canvas.height = 1;
	return canvas.toDataURL('image/webp').startsWith('data:image/webp');
}
