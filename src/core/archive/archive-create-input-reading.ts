import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Reads archive create bytes from inline input or stdin. */
export interface ArchiveCreateInputReading {
  readonly read: (
    input: Ro<{ readonly input?: unknown }>,
    io: Ro<IO>,
  ) => Promise<Buffer>;
}
