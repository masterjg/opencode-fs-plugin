import type { FileHandle } from 'node:fs/promises';
import type { FileTargetCreator } from './file-target-creator.js';
import type { FsCallRunner } from './fs-call-runner.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { Sandbox } from '../../sandbox/sandbox.js';
import type { Stats } from 'node:fs';

/** Creates file targets through the injected runtime and fs call runner. */
export class RuntimeFileTargetCreator implements FileTargetCreator {
  private readonly calls: Ro<FsCallRunner>;

  public constructor(calls: Ro<FsCallRunner>) {
    this.calls = calls;
  }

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
