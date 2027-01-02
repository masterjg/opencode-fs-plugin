import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { Options as CageOptions } from '@/tools/system/command/cage/options.js';
import type { Relaxation } from '@/tools/system/command/guards/relaxation.js';
import type { Ro } from '@/core/readonly/ro.js';
import { TimeUnits } from '@/core/time-units.js';

const ROOT_PATH = '/';

const RELAXATIONS: readonly Relaxation[] = ['signals-same-user', 'no-unix-sockets'];

const ALLOW_OTHER_PROCESSES: readonly string[] = ['proc-other-processes'];

const DECIDE_TIMEOUT_DAYS = 30;

const DECIDE_TIMEOUT_MS = TimeUnits.millisecondsPerDay * DECIDE_TIMEOUT_DAYS;

/**
 * Builds procage cage options from one caged command input.
 */
export class OptionsFor {
  private readonly allow: readonly string[] = ALLOW_OTHER_PROCESSES;

  private readonly relax: readonly Relaxation[] = RELAXATIONS;

  private readonly timeoutMs: number = DECIDE_TIMEOUT_MS;

  /**
   * Builds the configured value.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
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
