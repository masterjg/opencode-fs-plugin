import { DefaultResultRenderer } from '@/core/execution/format/default-result-renderer.js';

/** Shared result renderer instance for tests. */
export const renderer = new DefaultResultRenderer();

/** Binary content containing NUL bytes for detection tests. */
export const BINARY: Buffer = Buffer.from('010002', 'hex');
