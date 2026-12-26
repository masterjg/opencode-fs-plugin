import { BinaryAwareResultRenderer } from '@/core/execution/format/binary-aware-result-renderer.js';

const renderer = new BinaryAwareResultRenderer();
const BINARY: Buffer = Buffer.from('010002', 'hex');

/** Shared result renderer fixtures. */
export const resultRendererFixtures = {
  binary: BINARY,
  renderer,
};
