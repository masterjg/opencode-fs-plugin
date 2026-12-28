import type * as yauzl from 'yauzl';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ZipEntryKind } from './zip-entry-kind.js';

/** One planned ZIP extraction entry with resolved target and metadata. */
export interface PlannedZipEntry {
  readonly entry: Ro<yauzl.Entry>;
  readonly kind: ZipEntryKind;
  readonly linkname: string | undefined;
  readonly mode: number;
  readonly name: string;
  readonly target: ResolvedTarget;
}
