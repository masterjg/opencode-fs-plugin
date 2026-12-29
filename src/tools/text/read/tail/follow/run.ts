import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Options as TailFollowOptions } from './options.js';
import type { Range as TailRange } from '../range.js';

/** One follow invocation's deadline, target, options, and signal. */
export interface Run {
  readonly deadline: number;
  readonly full: string;
  readonly options: Ro<TailFollowOptions>;
  readonly runtime: Ro<Runtime>;
  readonly signal: Ro<AbortSignal>;
  readonly view: Ro<TailRange>;
}
