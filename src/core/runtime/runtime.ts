import type * as FsPromises from 'node:fs/promises';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Platform boundary for filesystem, environment, network, clock, and randomness access.
 */
export interface Runtime {
  readonly clearTimeout: (handle: Ro<NodeJS.Timeout | undefined>) => void;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly fetch: typeof globalThis.fetch;
  readonly filesystemId: (full: string) => Promise<string | undefined>;
  readonly fs: typeof FsPromises;
  readonly homedir: () => string;
  readonly now: () => number;
  readonly randomBytes: (size: number) => Buffer;
  readonly setTimeout: (callback: () => void, ms?: number) => NodeJS.Timeout;
  readonly tmpdir: () => string;
  readonly umask: () => number;
}
