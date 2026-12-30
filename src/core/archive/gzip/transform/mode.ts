import type { Buf } from '@/core/readonly/buf.js';

/**
 * Destination and byte transformation policy for gzip-style tools.
 */
export interface Mode {
  readonly destination: (requested: string) => string;
  readonly transform: (data: Buf) => Promise<Buffer>;
}
