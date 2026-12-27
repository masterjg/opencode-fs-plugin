/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type { PlannedZipEntry } from './planned-zip-entry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipContents } from './zip-contents.js';
import type { ZipOverwriteOptions } from './zip-overwrite-options.js';

/** Plans ZIP extraction entries with overwrite and path-safety checks. */
export interface ZipPlanning {
  readonly plan: (
    ctx: Ro<RunContext>,
    zip: ZipContents,
    input: Ro<ZipOverwriteOptions>,
    root: string,
  ) => Promise<PlannedZipEntry[]>;
}
