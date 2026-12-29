import { friendlyPdfError } from './errors.js';
import { createItemId, formatBytes, outputFileName, pageCountLabel, sourceFormatLabel } from './formats.js';
import { ImagePageRenderer } from './image-renderer.js';
import { PdfIntake } from './intake.js';
import { BuildCancelledError, PdfBuilder } from './pdf-builder.js';
import { PdfSourceReader } from './pdf-source.js';
import { DEFAULT_SETTINGS, type BuildResult, type PdfSettings, type PdfSourceItem } from './types.js';

type BuildStatus = 'idle' | 'building' | 'done' | 'error';

/**
 * Reactive owner of the document being assembled: intake, probing, ordering,
 * and the explicit build. Building is a button press, not a side effect of
 * changing a setting, so a large merge is never restarted by accident.
 */
export class PdfProcessor {
	items = $state<PdfSourceItem[]>([]);
	settings = $state<PdfSettings>({ ...DEFAULT_SETTINGS });
	status = $state<BuildStatus>('idle');
	progress = $state(0);
	progressLabel = $state('');
	result = $state<BuildResult | undefined>();
	error = $state('');
	/** Files left out of the last build, one friendly line each. */
	skipped = $state<string[]>([]);

	private readonly intake = new PdfIntake();
	private readonly builder = new PdfBuilder();
	private readonly prober = new ImagePageRenderer();
	private buildToken = 0;
	private probeQueue: string[] = [];
	private activeProbes = 0;
	private readonly maxConcurrentProbes = 2;

	get readyItems() {
		return this.items.filter((item) => item.status === 'ready');
	}

	get probingCount() {
		return this.items.filter((item) => item.status === 'probing').length;
	}

	get canBuild() {
		return this.readyItems.length > 0 && this.probingCount === 0 && this.status !== 'building';
	}

	/** Known page total; text pages only become known once built. */
	get estimatedPages() {
		return this.readyItems.reduce((sum, item) => sum + (item.pages ?? 1), 0);
	}

	addFiles(files: FileList | ArrayLike<File> | null | undefined): string[] {
		if (!files || files.length === 0) return [];
		if (this.status === 'building') {
			return ['Wait for the current build to finish before adding files.'];
		}

		const existingBytes = this.items.reduce((sum, item) => sum + item.size, 0);
		const { accepted, rejected } = this.intake.filter(files, this.items.length, existingBytes);
		if (accepted.length === 0) return rejected;

		const added: PdfSourceItem[] = accepted.map(({ file, kind }) => ({
			id: createItemId(),
			file,
			name: file.name,
			size: file.size,
			kind,
			status: 'probing',
			detail: `${sourceFormatLabel(file, kind)} · ${formatBytes(file.size)}`,
			rotation: 0,
			thumbUrl: kind === 'image' ? URL.createObjectURL(file) : undefined
		}));

		this.items = [...this.items, ...added];
		this.invalidateResult();
		this.enqueueProbes(added.map((item) => item.id));
		return rejected;
	}

	async build() {
		if (!this.canBuild) return;

		const token = ++this.buildToken;
		const items = [...this.readyItems];
		// Snapshot settings so a build's result and filename always match.
		const settings = { ...this.settings };
		this.status = 'building';
		this.error = '';
		this.skipped = [];
		this.result = undefined;
		this.progress = 0;
		this.progressLabel = `Building from ${items.length} ${items.length === 1 ? 'file' : 'files'}…`;

		try {
			const outcome = await this.builder.build(items, settings, {
				isCancelled: () => token !== this.buildToken,
				onProgress: (progress) => {
					if (token !== this.buildToken) return;
					this.progress = progress.total > 0 ? progress.done / progress.total : 0;
					this.progressLabel = `${progress.currentName} (${progress.done}/${progress.total})`;
				}
			});

			if (token !== this.buildToken) return;

			const blob = new Blob([outcome.bytes], { type: 'application/pdf' });
			const fileName = outputFileName(settings.title, items[0]?.name ?? 'elluzion-document.pdf');
			this.result = {
				blob,
				url: URL.createObjectURL(blob),
				fileName,
				pages: outcome.pages,
				size: blob.size
			};
			this.skipped = outcome.skipped;
			this.status = 'done';
			this.progressLabel = '';
		} catch (buildError) {
			if (token !== this.buildToken || buildError instanceof BuildCancelledError) return;

			this.status = 'error';
			this.error = friendlyPdfError(buildError);
			this.progressLabel = '';
		}
	}

	cancel() {
		if (this.status !== 'building') return;
		this.buildToken += 1;
		this.status = 'idle';
		this.progress = 0;
		this.progressLabel = '';
	}

	/** Any change to files or settings makes a finished PDF stale. */
	invalidateResult() {
		if (this.result?.url) URL.revokeObjectURL(this.result.url);
		this.result = undefined;
		this.skipped = [];
		if (this.status === 'done' || this.status === 'error') this.status = 'idle';
		this.error = '';
	}

	clearError() {
		this.error = '';
		if (this.status === 'error') this.status = 'idle';
	}

	move(id: string, direction: -1 | 1) {
		const index = this.items.findIndex((item) => item.id === id);
		const target = index + direction;
		if (index < 0 || target < 0 || target >= this.items.length) return;

		const next = [...this.items];
		[next[index], next[target]] = [next[target], next[index]];
		this.items = next;
		this.invalidateResult();
	}

	reorder(id: string, toIndex: number) {
		const from = this.items.findIndex((item) => item.id === id);
		if (from < 0 || toIndex < 0 || toIndex >= this.items.length || from === toIndex) return;

		const next = [...this.items];
		const [moved] = next.splice(from, 1);
		next.splice(toIndex, 0, moved);
		this.items = next;
		this.invalidateResult();
	}

	rotate(id: string) {
		const item = this.items.find((entry) => entry.id === id);
		if (!item) return;
		this.updateItem(id, { rotation: (item.rotation + 90) % 360 });
		this.invalidateResult();
	}

	removeItem(id: string) {
		const item = this.items.find((entry) => entry.id === id);
		if (item?.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
		this.items = this.items.filter((entry) => entry.id !== id);
		this.invalidateResult();
	}

	clearAll() {
		this.cancel();
		this.probeQueue = [];
		for (const item of this.items) {
			if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
		}
		this.items = [];
		this.invalidateResult();
	}

	dispose() {
		this.buildToken += 1;
		this.probeQueue = [];
		this.builder.dispose();
		this.prober.dispose();
		for (const item of this.items) {
			if (item.thumbUrl) URL.revokeObjectURL(item.thumbUrl);
		}
		if (this.result?.url) URL.revokeObjectURL(this.result.url);
	}

	private enqueueProbes(ids: string[]) {
		this.probeQueue.push(...ids);
		this.pumpProbes();
	}

	/** Keeps only a couple of probes alive at once so grouped PDFs do not spike memory. */
	private pumpProbes() {
		while (this.activeProbes < this.maxConcurrentProbes && this.probeQueue.length > 0) {
			const id = this.probeQueue.shift();
			if (!id) break;
			if (!this.items.some((item) => item.id === id)) continue;

			this.activeProbes += 1;
			void this.probe(id).finally(() => {
				this.activeProbes -= 1;
				this.pumpProbes();
			});
		}
	}

	private async probe(id: string) {
		const item = this.items.find((entry) => entry.id === id);
		if (!item) return;

		try {
			if (item.kind === 'pdf') {
				const { pages } = await PdfSourceReader.probe(item.file);
				if (!this.hasItem(id)) return;
				this.updateItem(id, {
					status: 'ready',
					pages,
					detail: `PDF · ${pageCountLabel(pages)} · ${formatBytes(item.size)}`
				});
			} else if (item.kind === 'image') {
				const size = await this.prober.probe(item.file);
				if (!this.hasItem(id)) return;
				this.updateItem(id, {
					status: 'ready',
					width: size?.width,
					height: size?.height,
					detail: size
						? `${sourceFormatLabel(item.file, 'image')} · ${size.width.toLocaleString()} × ${size.height.toLocaleString()}`
						: `${sourceFormatLabel(item.file, 'image')} · ${formatBytes(item.size)}`
				});
			} else {
				if (!this.hasItem(id)) return;
				this.updateItem(id, { status: 'ready' });
			}
			this.invalidateResult();
		} catch (probeError) {
			if (!this.hasItem(id)) return;
			this.updateItem(id, { status: 'error', error: friendlyPdfError(probeError) });
			this.invalidateResult();
		}
	}

	private hasItem(id: string) {
		return this.items.some((item) => item.id === id);
	}

	private updateItem(id: string, patch: Partial<PdfSourceItem>) {
		this.items = this.items.map((item) => (item.id === id ? { ...item, ...patch } : item));
	}
}
