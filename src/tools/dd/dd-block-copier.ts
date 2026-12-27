import type { DdInput } from './dd-input.js';
import type { DdRun } from './dd-run.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Copies dd block data and writes or streams the result. */
export interface DdBlockCopier {
  readonly run: (
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
  ) => Promise<DdRun>;
}
