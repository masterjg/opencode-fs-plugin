import type * as Procage from 'procage';
import type { Cage as CagedCage } from '@/tools/system/command/caged/cage.js';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { Violation as CommandViolation } from '@/tools/system/command/guards/violation.js';
import type { SpawnOptions as ProcageSpawnOptions } from '@/tools/system/command/procage/spawn-options.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

/**
 * Adapts the procage Cage surface to the command tool's minimal contracts.
 */
export class CageAdapter implements CagedCage {
  private readonly cage: Ro<Procage.Cage>;

  /**
   * Wraps one constructed procage cage.
   *
   * @param cage The cage input.
   */
  public constructor(cage: unknown) {
    if (!CageAdapter.isProcageCage(cage)) {
      throw new Error('procage did not return a cage instance.');
    }
    this.cage = cage;
  }

  /**
   * Reports whether a value exposes the procage cage spawn method.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isProcageCage(value: unknown): value is Procage.Cage {
    return typeof value === 'object'
      && value !== null
      && typeof Reflect.get(value, 'spawn') === 'function';
  }

  /**
   * Spawns a caged command and exposes its minimal child surface.
   *
   * @param command The command input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public async spawn(
    command: readonly string[],
    options: Ro<ProcageSpawnOptions>,
  ): Promise<CagedChild> {
    const spawnOptions: Procage.SpawnOptions & { readonly shell?: false } = {
      ...typeof options.cwd === 'undefined' ? {} : { cwd: options.cwd },
      ...typeof options.env === 'undefined' ? {} : { env: { ...options.env } },
      ...typeof options.stdin === 'undefined' ? {} : { stdin: options.stdin },
      shell: false,
    };
    const run: Procage.Run = await this.cage.spawn([...command], spawnOptions);
    return {
      /**
       * Closes the configured value.
       */
      close: (): void => {
        run.close();
      },

      /**
       * Handles the kill operation.
       */
      kill: (): void => {
        run.kill();
      },

      /**
       * Handles the output operation.
       *
       * @param outputOptions The output options input.
       * @returns The resulting value.
       */
      output: async (outputOptions): Promise<SpawnOutcome> => await run.output(outputOptions),

      /**
       * Handles the violations operation.
       *
       * @returns The resulting value.
       */
      violations: async (): Promise<Ro<readonly CommandViolation[]>> => await run.violations(),
    };
  }
}
