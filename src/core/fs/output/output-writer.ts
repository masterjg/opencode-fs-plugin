import type { FileHandle } from 'node:fs/promises';
import type { OutputWriteOptions } from './output-write-options.js';
import type { ResolvedTarget } from '../../sandbox/resolved-target.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Sandbox } from '../../sandbox/sandbox.js';

/** Resolves and writes output files without following a final symlink. */
export interface OutputWriter {
  readonly boundary: (full: string) => string;
  readonly open: (
    full: string,
    append?: boolean,
    mode?: number,
  ) => Promise<FileHandle>;
  readonly resolve: (sandbox: Ro<Sandbox>, target: string) => Promise<ResolvedTarget>;
  readonly write: (
    full: string,
    data: Ro<AsyncIterable<Buffer> | Buffer>,
    options?: Ro<OutputWriteOptions>,
  ) => Promise<void>;
}
