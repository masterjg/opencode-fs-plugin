import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

/**
 * Executes one proxied attempt and falls back to networking off when needed.
 */
export interface Executor {
  readonly execute: (
    ctx: Ro<RunContext>,
    base: Ro<Omit<CagedInput, 'network'>>,
    assertNetwork: (resource: string) => Promise<void>,
  ) => Promise<NetworkAttempt>;
}
