import { DefaultResultRenderer } from '@/core/execution/format/default-result-renderer.js';

const renderer = new DefaultResultRenderer();
const BINARY: Buffer = Buffer.from('010002', 'hex');

/** Shared result renderer fixtures. */
export const resultRendererFixtures = {
  binary: BINARY,
  renderer,
};
