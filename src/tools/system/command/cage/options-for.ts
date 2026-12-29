import type { Input as CagedInput } from '../caged/input.js';
import type { Options as CageOptions } from './options.js';
import type { Relaxation } from '../guards/relaxation.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { Values } from '@/core/support/numbers/values.js';

const ROOT_PATH = '/';
const RELAXATIONS: readonly Relaxation[] = ['signals-same-user', 'no-unix-sockets'];
const ALLOW_OTHER_PROCESSES: readonly string[] = ['proc-other-processes'];
const DECIDE_TIMEOUT_MS = Values.sixty * Values.thousand;

/** Builds procage cage options from one caged command input. */
export class OptionsFor {
  private readonly allow: readonly string[] = ALLOW_OTHER_PROCESSES;

  private readonly relax: readonly Relaxation[] = RELAXATIONS;

  private readonly timeoutMs: number = DECIDE_TIMEOUT_MS;

  public build(input: Ro<CagedInput>): CageOptions {
    const relax: Relaxation[] = [...this.relax];
    const { pathDecider } = input;
    const options: CageOptions = {
      acceptSpawnSnapshot: true,
      fileViolations: true,
      ...input.externalRoots.includes(ROOT_PATH) ? { allow: [...this.allow] } : {},
      relax,
      violations: true,
      ...typeof pathDecider === 'undefined' ? {} : { decidePath: pathDecider },
    };
    if (typeof input.network === 'undefined') {
      return typeof pathDecider === 'undefined'
        ? options
        : {
          ...options,
          decideTimeoutMs: this.timeoutMs,
        };
    }
    return {
      ...options,
      decide: input.network,
      decideLocal: true,
      decideTimeoutMs: this.timeoutMs,
    };
  }
}
