/** Phones and tablets: touch input, less memory, no drag and drop. */
export const isHandheld = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

/**
 * Safari on iOS renders a PDF inside an iframe as a single non-scrollable page
 * image, so the inline preview cannot show more than page 1 there. Those
 * browsers get a link to the built-in viewer instead.
 */
export const isIosSafari =
	typeof navigator !== 'undefined' &&
	/iPad|iPhone|iPod/.test(navigator.userAgent) &&
	/AppleWebKit\//.test(navigator.userAgent) &&
	!/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);
