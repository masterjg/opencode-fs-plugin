import type { Watch as AbortWatch } from '@/core/runtime/abort/watch.js';
import type { Child as CagedChild } from '@/tools/system/command/caged/child.js';
import type { Input as CagedInput } from '@/tools/system/command/caged/input.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { FilterViolations } from '@/tools/system/command/guards/filter-violations.js';
import type { Mode as NetworkMode } from '@/tools/system/command/network/mode.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SpawnOutcome } from '@/tools/system/command/execution/internals/spawn-outcome.js';

const ABORTED_EXIT_CODE: number = 130;

const EMPTY_BUFFER_BYTES = 0;

const TIMEOUT_EXIT_CODE: number = 124;

/**
 * Builds exec outcomes and network labels for caged child runs.
 */
export class CagedOutcomeBuilder {
  private readonly violations: Ro<FilterViolations>;

  /**
   * Creates an outcome builder backed by violation filtering.
   *
   * @param violations The violations input.
   */
  public constructor(violations: Ro<FilterViolations>) {
    this.violations = violations;
  }

  /**
   * Builds the outcome for a run interrupted before output collection.
   *
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public static failed(mode: NetworkMode): ExecOutcome {
    const stderr: Buffer = Buffer.alloc(EMPTY_BUFFER_BYTES);
    const stdout: Buffer = Buffer.alloc(EMPTY_BUFFER_BYTES);
    return {
      aborted: true,
      exitCode: ABORTED_EXIT_CODE,
      networkMode: mode,
      signal: null,
      stderr,
      stdout,
      timedOut: false,
      violations: [],
    };
  }

  /**
   * Reports the network mode label for one caged input.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public static networkMode(input: Ro<CagedInput>): NetworkMode {
    return typeof input.network === 'undefined' ? 'disabled' : 'proxy';
  }

  /**
   * Builds the outcome from a completed spawn and child state.
   *
   * @param out The out input.
   * @param child The child input.
   * @param state The state input.
   * @returns The resulting value.
   */
  public async from(
    out: Ro<SpawnOutcome>,
    child: Ro<CagedChild>,
    state: Ro<{ readonly mode: NetworkMode; readonly watch: Ro<AbortWatch> }>,
  ): Promise<ExecOutcome> {
    const violations = this.violations.filter(await child.violations());
    let exitCode: number = out.exitCode ?? ExitCodes.failure;
    if (out.timedOut) {
      exitCode = TIMEOUT_EXIT_CODE;
    } else if (state.watch.aborted()) {
      exitCode = ABORTED_EXIT_CODE;
    }
    return {
      aborted: state.watch.aborted(),
      exitCode,
      networkMode: state.mode,
      signal: out.signal,
      stderr: out.stderr,
      stdout: out.stdout,
      timedOut: out.timedOut,
      violations: [...violations],
    };
  }
}
