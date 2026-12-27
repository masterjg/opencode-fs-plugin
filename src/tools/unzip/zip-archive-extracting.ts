/* eslint-disable @typescript-eslint/prefer-readonly-parameter-types -- yauzl entry types are mutable */
import type { PlannedZipEntry } from '@/tools/shared/zip/planned-zip-entry.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ZipContents } from '@/tools/shared/zip/zip-contents.js';

/** Extracts planned ZIP entries into their resolved destination root. */
export interface ZipArchiveExtracting {
  readonly extract: (
    ctx: Ro<RunContext>,
    zip: ZipContents,
    rootTarget: ResolvedTarget,
    planned: readonly PlannedZipEntry[],
  ) => Promise<string[]>;
}
