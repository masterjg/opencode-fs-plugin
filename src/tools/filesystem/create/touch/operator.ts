import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimePathOperator } from '@/core/fs/path-tools/runtime-path-operator.js';
import type { Stats } from 'node:fs';
import type { Input as TouchInput } from '@/tools/filesystem/create/touch/input.js';
import type { Times as TouchTimes } from '@/tools/filesystem/create/touch/times.js';

/**
 * Runtime-backed touch path preparation and timestamp application.
 */
export class Operator extends RuntimePathOperator {
  /**
   * Handles the enabled operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static enabled(value: boolean | undefined): boolean {
    return value ?? false;
  }

  /**
   * Applies the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param base The base input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async apply(
    ctx: Ro<RunContext>,
    input: Ro<TouchInput>,
    base: Ro<TouchTimes>,
    requested: string,
  ): Promise<boolean> {
    const noDereference: boolean = Operator.enabled(input.noDereference);
    const modifyOnly: boolean = Operator.enabled(input.modifyOnly);
    const accessOnly: boolean = Operator.enabled(input.accessOnly);
    const prepared = await this.prepare(
      ctx,
      requested,
      noDereference,
      Operator.enabled(input.noCreate),
    );
    if (typeof prepared.stats === 'undefined') {
      return false;
    }
    const stats: Stats = prepared.stats;
    const atime: Date = modifyOnly ? stats.atime : base.atime;
    const mtime: Date = accessOnly ? stats.mtime : base.mtime;
    const times: TouchTimes = { atime, mtime };
    await this.setTimes(
      prepared.target.full,
      times,
      noDereference,
    );
    return true;
  }

  /**
   * Sets the times.
   *
   * @param full The full input.
   * @param times The times input.
   * @param noDereference The no dereference input.
   */
  private async setTimes(
    full: string,
    times: Ro<TouchTimes>,
    noDereference: boolean,
  ): Promise<void> {
    try {
      if (noDereference) {
        await this.runtime.fs.lutimes(
          full,
          times.atime,
          times.mtime,
        );
        return;
      }
      await this.runtime.fs.utimes(
        full,
        times.atime,
        times.mtime,
      );
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
