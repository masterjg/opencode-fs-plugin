import type { Buf } from '@/core/support/readonly/buf.js';
import type { CommandViolation } from './command-violation.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SpawnOutcome } from './spawn-outcome.js';

/** Minimal procage run surface used by the caged child runner. */
export interface CagedChild {
  close: () => void;
  kill: () => void;
  output: (options: Ro<{
    readonly input?: Buf;
    readonly timeout: number;
  }>) => Promise<SpawnOutcome>;
  violations: () => Promise<Ro<readonly CommandViolation[]>>;
}
