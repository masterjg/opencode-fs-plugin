import type { DuMeasurement } from '@/tools/du/du-measurement.js';
import type { DuOptions } from '@/tools/du/du-options.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Measures one resolved du root argument. */
export interface DuMeasurer {
  readonly measure: (
    ctx: Ro<RunContext>,
    target: Ro<InputTarget>,
    options: Ro<DuOptions>,
  ) => Promise<DuMeasurement>;
}
