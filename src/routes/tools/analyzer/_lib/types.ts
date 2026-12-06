/**
 * Audio data sent from the page to the analysis worker.
 * All channels are already downsampled to {@link TARGET_SAMPLE_RATE}.
 */
export type AnalysisInput = {
	left: Float32Array;
	/** Missing for mono files. */
	right?: Float32Array;
};

/** Sample rate the key/tempo algorithms are tuned for. */
export const TARGET_SAMPLE_RATE = 16000;

export type KeyData = {
	key: string;
	scale: string;
	/** How well the extracted key fits, between 0 and 1. */
	strength: number;
};

export type LoudnessData = {
	/** Integrated loudness in LUFS. */
	overall: number;
	/** Loudness range in LU. */
	range: number;
	/** Sample peak in dBFS. */
	peak: number;
};

export type WorkerData = {
	keyData?: KeyData;
	/** Tempo used for display (the raw estimate may have been octave-corrected). */
	tempo?: number;
	/** Unmodified tempo estimate of the algorithm. */
	tempoRaw?: number;
	loudness?: LoudnessData;
};

export type WorkerStatus = {
	/** 0 to 1. */
	progress: number;
	checkpoint: string;
};

export type WorkerUpdate = {
	data?: WorkerData;
	status?: WorkerStatus;
	error?: string;
};

export type WaveformPeaks = {
	/** Peak magnitudes above the centre line, 0 to 1. */
	upper: number[];
	/** Peak magnitudes below the centre line, 0 to 1. */
	lower: number[];
};

/**
 * A finished analysis. Everything needed to show the result again is plain
 * data, so records can be kept in session storage for the life of the tab. The
 * audio file itself is not stored; it is kept in memory for the session.
 */
export type AnalysisRecord = {
	id: string;
	name: string;
	size: number;
	/** MIME type, used when the extension is missing or unusual. */
	type: string;
	duration: number;
	channels: number;
	/** Derived from size and duration for compressed formats. */
	bitrate?: number;
	peaks?: WaveformPeaks;
	result: WorkerData;
	createdAt: number;
};

/** A file currently moving through the analysis queue. */
export type LiveAnalysis = {
	id: string;
	file: File;
	name: string;
	size: number;
	type: string;
	info?: { duration: number; channels: number };
	bitrate?: number;
	peaks?: WaveformPeaks;
	result: WorkerData;
};
