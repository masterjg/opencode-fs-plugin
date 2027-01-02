import type { Buf } from '@/core/readonly/buf.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

/**
 * Minimal procage run surface used by the caged child runner.
 */
export interface Child {
  close: () => void;
  kill: () => void;
  output: (options: Ro<{
    readonly input?: Buf;
    readonly timeout?: number;
  }>) => Promise<SpawnOutcome>;
  violations: () => Promise<Ro<readonly CommandViolation[]>>;
}
