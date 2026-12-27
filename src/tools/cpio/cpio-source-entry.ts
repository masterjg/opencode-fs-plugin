import type { CpioMember } from './cpio-member.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';

/** One collected cpio create source entry and whether it is a directory. */
export interface CpioSourceEntry {
  readonly directory: boolean;
  readonly entry: CpioMember;
  readonly target: ResolvedTarget;
}
