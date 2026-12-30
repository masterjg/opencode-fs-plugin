import type { FileHandle } from 'node:fs/promises';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

/**
 * Creates file targets through the injected runtime and fs call runner.
 */
export class RuntimeFileTargetCreator {
  private readonly calls: Ro<FsCallRunner>;

  /**
   * Creates the runtime file target creator instance.
   *
   * @param calls The calls input.
   */
  public constructor(calls: Ro<FsCallRunner>) {
    this.calls = calls;
  }

  /**
   * Creates the configured value.
   *
   * @param runtime The runtime input.
   * @param sandbox The sandbox input.
   * @param full The full input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async create(
    runtime: Ro<Runtime>,
    sandbox: Ro<Sandbox>,
    full: string,
    requested: string,
  ): Promise<Stats> {
    return await this.calls.run(async (): Promise<Stats> => {
      const handle: FileHandle = await runtime.fs.open(full, 'a');
      await handle.close();
      return await sandbox.lstat(full, requested);
    });
  }
}
