import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TailFollowOptions } from './tail-follow-options.js';
import type { TailRange } from './tail-range.js';

/** One follow invocation's deadline, target, options, and signal. */
export interface TailFollowRun {
  readonly deadline: number;
  readonly full: string;
  readonly options: Ro<TailFollowOptions>;
  readonly runtime: Ro<Runtime>;
  readonly signal: Ro<AbortSignal>;
  readonly view: Ro<TailRange>;
}
