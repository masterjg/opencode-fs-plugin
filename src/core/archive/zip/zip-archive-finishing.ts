import type { Ro } from '@/core/support/readonly/ro.js';
import type { ZipWriter } from './zip-writer.js';

/** Finalizes a streaming ZIP writer and collects its bytes. */
export interface ZipArchiveFinishing {
  readonly finish: (writer: Ro<ZipWriter>) => Promise<Buffer>;
}
