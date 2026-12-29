import type { WriteOptions as OutputWriteOptions } from './write-options.js';
import type { ResolvedTarget } from '../../sandbox/targets/resolved-target.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Sandbox } from '../../sandbox/lifecycle/sandbox.js';

/** Resolves and writes output files without following a final symlink. */
export interface Writer {
  readonly boundary: (full: string) => string;
  readonly resolve: (sandbox: Ro<Sandbox>, target: string) => Promise<ResolvedTarget>;
  readonly write: (
    full: string,
    data: Ro<AsyncIterable<Buffer> | Buffer>,
    options?: Ro<OutputWriteOptions>,
  ) => Promise<void>;
}
