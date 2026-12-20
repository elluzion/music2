import { MAX_FILE_SIZE, MAX_FILES, MAX_TOTAL_SIZE, classifyFile, formatBytes } from './formats.js';
import type { SourceKind } from './types.js';

export interface AcceptedFile {
	file: File;
	kind: SourceKind;
}

/**
 * Decides which dropped files may join the document and explains every
 * rejection in one sentence, so a mixed drop fails per file, not all at once.
 */
export class PdfIntake {
	filter(
		files: ArrayLike<File>,
		existingCount: number,
		existingBytes: number
	): { accepted: AcceptedFile[]; rejected: string[] } {
		const rejected: string[] = [];
		const accepted: AcceptedFile[] = [];
		let total = existingBytes;

		for (const file of Array.from(files)) {
			const kind = classifyFile(file);
			if (!kind) {
				rejected.push(`"${file.name}" is not a PDF, image, or text file.`);
				continue;
			}

			if (file.size === 0) {
				rejected.push(`"${file.name}" is empty.`);
				continue;
			}

			if (file.size > MAX_FILE_SIZE) {
				rejected.push(`"${file.name}" is larger than ${formatBytes(MAX_FILE_SIZE)}.`);
				continue;
			}

			if (existingCount + accepted.length >= MAX_FILES) {
				rejected.push(`Only ${MAX_FILES} files can be combined at once.`);
				break;
			}

			if (total + file.size > MAX_TOTAL_SIZE) {
				rejected.push(`Adding "${file.name}" would exceed ${formatBytes(MAX_TOTAL_SIZE)} of source files.`);
				continue;
			}

			total += file.size;
			accepted.push({ file, kind });
		}

		return { accepted, rejected };
	}
}
