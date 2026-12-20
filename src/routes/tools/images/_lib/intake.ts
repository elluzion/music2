import { MAX_FILES, MAX_FILE_SIZE, formatBytes, isSupportedInput } from './formats.js';

export function filterAcceptedFiles(
	files: ArrayLike<File>,
	room: number
): { accepted: File[]; rejected: string[] } {
	const rejected: string[] = [];
	const accepted: File[] = [];

	for (const file of Array.from(files)) {
		if (!isSupportedInput(file)) {
			rejected.push(`"${file.name}" is not an image or RAW file.`);
			continue;
		}

		if (file.size > MAX_FILE_SIZE) {
			rejected.push(`"${file.name}" is larger than ${formatBytes(MAX_FILE_SIZE)}.`);
			continue;
		}

		if (accepted.length >= room) {
			rejected.push(`Only ${MAX_FILES} files can be handled at once.`);
			break;
		}

		accepted.push(file);
	}

	return { accepted, rejected };
}
