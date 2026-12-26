import type { Buf } from './buf.js';
import type { Ro } from './ro.js';

/** Narrows a readable binary or stream value to a Buffer. */
export const isBufferValue = (value: Ro<Buffer | AsyncIterable<Buffer>>): value is Buf => Buffer.isBuffer(value);
