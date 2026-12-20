import { decodeHeif } from './decoder-core.js';
import { startFallbackWorker } from './fallback-worker.js';

startFallbackWorker(decodeHeif);
