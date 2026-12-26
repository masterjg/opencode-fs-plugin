import type { RenderedResult } from '../../src/core/format.js';

/** Minimal successful tool result used by job tests. */
export const ok: RenderedResult = { content: 'ok', metadata: { ok: true } };
