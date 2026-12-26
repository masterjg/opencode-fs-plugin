import type { Ro } from '../../support/readonly/ro.js';
import type { Sandbox } from '../../sandbox/sandbox.js';
import type { Stats } from 'node:fs';

/** Reads optional lstat metadata from a sandbox, tolerating not-found. */
export interface SandboxOptionalStatsReader {
  readonly read: (
    sandbox: Ro<Sandbox>,
    full: string,
    requested: string,
  ) => Promise<Stats | undefined>;
}
