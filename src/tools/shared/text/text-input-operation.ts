import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/** Shared callback shape for opening, collecting, or splitting text inputs. */
export type TextInputOperation<TResult> = (
  ctx: Ro<RunContext>,
  paths: readonly string[],
  stdin?: Ro<AsyncIterable<Buffer>>,
) => Promise<TResult>;
