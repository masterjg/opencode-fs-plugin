import type { Buf } from './buf.js';
import type { Ro } from './ro.js';

/** Narrows readable binary or stream values to Buffers. */
export interface BufferGuard {
  readonly isBufferValue: (value: Ro<Buffer | AsyncIterable<Buffer>>) => value is Buf;
}
