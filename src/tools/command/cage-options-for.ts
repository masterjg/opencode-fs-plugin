import type { CagedInput } from './caged-input.js';
import type { CageOptions } from './cage-options.js';
import type { CageOptionsBuilder } from './cage-options-builder.js';
import type { Relaxation } from './relaxation.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIXTY } from '@/core/support/numbers/sixty.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';

const ROOT_PATH = '/';
const RELAXATIONS: readonly Relaxation[] = ['signals-same-user', 'no-unix-sockets'];
const ALLOW_OTHER_PROCESSES: readonly string[] = ['proc-other-processes'];
const DECIDE_TIMEOUT_MS = SIXTY * THOUSAND;

/** Builds procage cage options from one caged command input. */
export class CageOptionsFor implements CageOptionsBuilder {
  private readonly allow: readonly string[] = ALLOW_OTHER_PROCESSES;

  private readonly relax: readonly Relaxation[] = RELAXATIONS;

  private readonly timeoutMs: number = DECIDE_TIMEOUT_MS;

  public build(input: Ro<CagedInput>): CageOptions {
    const relax: Relaxation[] = [...this.relax];
    const options: CageOptions = {
      acceptSpawnSnapshot: true,
      ...input.externalRoots.includes(ROOT_PATH) ? { allow: [...this.allow] } : {},
      relax,
      violations: true,
    };
    if (typeof input.network === 'undefined') {
      return options;
    }
    return {
      ...options,
      decide: input.network,
      decideLocal: true,
      decideTimeoutMs: this.timeoutMs,
    };
  }
}
