import type { ArchiveMember } from '@/core/archive/archive-member.js';
import type { CpioInput } from './cpio-input.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Collects cpio members from stdin or requested filesystem paths. */
export interface CpioSourceCollecting {
  readonly collect: (
    ctx: Ro<RunContext>,
    input: Ro<CpioInput>,
    io: Ro<IO>,
  ) => Promise<ArchiveMember[]>;
}
