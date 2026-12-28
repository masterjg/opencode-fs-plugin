import type { Buf } from '@/core/support/readonly/buf.js';

/** Destination and byte transformation policy for gzip-style tools. */
export interface TransformMode {
  readonly destination: (requested: string) => string;
  readonly transform: (data: Buf) => Promise<Buffer>;
}
