import pako from 'pako';
import { decodeTiff } from './decoder-core.js';
import { startFallbackWorker } from './fallback-worker.js';

// UTIF's browser bundle looks up pako on the global object.
(globalThis as { pako?: typeof pako }).pako = pako;
startFallbackWorker(decodeTiff);
