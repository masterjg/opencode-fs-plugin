import type { Buf } from '@/core/support/readonly/buf.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SplitOptions } from './split-options.js';

/** Plans split byte/line chunks and their output names. */
export interface ChunkPlanner {
  readonly bytes: (data: Buf, size: number) => Buffer[];
  readonly lines: (data: Buf, size: number) => Promise<Buffer[]>;
  readonly names: (count: number, options: Ro<SplitOptions>) => string[];
  readonly validateCapacity: (
    count: number,
    suffixLength: number,
    numeric: boolean,
  ) => void;
}
