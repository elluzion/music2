/** Phones and tablets: touch input, less memory, no drag and drop. */
export const isHandheld = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
