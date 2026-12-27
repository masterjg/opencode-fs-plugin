import type { ChmodInput } from './chmod-input.js';
import type { ChmodTarget } from './chmod-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Resolves chmod targets and reference modes. */
export interface ChmodResolver {
  readonly referenceMode: (ctx: Ro<RunContext>, input: Ro<ChmodInput>) => Promise<number | undefined>;
  readonly targets: (
    ctx: Ro<RunContext>,
    requested: string,
    input: Ro<ChmodInput>,
  ) => Promise<ChmodTarget[]>;
}
