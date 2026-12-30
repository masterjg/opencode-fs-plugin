import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Options as TailFollowOptions } from '@/tools/text/read/tail/follow/options.js';
import type { Range as TailRange } from '@/tools/text/read/tail/range.js';

/**
 * One follow invocation's deadline, target, options, and signal.
 */
export interface Run {
  readonly deadline: number;
  readonly full: string;
  readonly options: Ro<TailFollowOptions>;
  readonly runtime: Ro<Runtime>;
  readonly signal: Ro<AbortSignal>;
  readonly view: Ro<TailRange>;
}
