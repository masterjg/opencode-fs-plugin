import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TouchInput } from './touch-input.js';
import type { TouchTimes } from './touch-times.js';

/** Resolves touch timestamps from reference, date, or GNU timestamp input. */
export interface TouchTimeResolver {
  readonly resolve: (ctx: Ro<RunContext>, input: Ro<TouchInput>) => Promise<TouchTimes>;
}
