import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { RuntimePathOperator } from '@/core/fs/path-tools/runtime-path-operator.js';
import type { Stats } from 'node:fs';
import type { TouchFileApplier } from './touch-file-applier.js';
import type { TouchInput } from './touch-input.js';
import type { TouchTimes } from './touch-times.js';

/** Runtime-backed touch path preparation and timestamp application. */
export class TouchOperator extends RuntimePathOperator implements TouchFileApplier {
  private static enabled(value: boolean | undefined): boolean {
    return value ?? false;
  }

  public async apply(
    ctx: Ro<RunContext>,
    input: Ro<TouchInput>,
    base: Ro<TouchTimes>,
    requested: string,
  ): Promise<boolean> {
    const noDereference: boolean = TouchOperator.enabled(input.noDereference);
    const modifyOnly: boolean = TouchOperator.enabled(input.modifyOnly);
    const accessOnly: boolean = TouchOperator.enabled(input.accessOnly);
    const prepared = await this.prepare(
      ctx,
      requested,
      noDereference,
      TouchOperator.enabled(input.noCreate),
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
