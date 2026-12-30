import type { FileHandle } from 'node:fs/promises';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { constants as fsConstants } from 'node:fs';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/**
 * Runtime-backed output opener using no-follow create flags.
 */
export class RuntimeOutputFileOpener {
  private readonly dependencies: Ro<OutputFileOpenerDependencies>;

  /**
   * Creates the runtime output file opener instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<OutputFileOpenerDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Opens the configured value.
   *
   * @param full The full input.
   * @param append The append input.
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public async open(full: string, append?: boolean, mode?: number): Promise<FileHandle> {
    const flags: number = fsConstants.O_WRONLY
      + fsConstants.O_CREAT
      + fsConstants.O_NOFOLLOW
      + (append ?? false ? fsConstants.O_APPEND : fsConstants.O_TRUNC);
    return await this.dependencies.calls.run(
      async (): Promise<FileHandle> => await this.dependencies.runtime.fs.open(
        full,
        flags,
        mode,
      ),
    );
  }
}

/**
 * Collaborators required by the runtime output-file opener.
 */
interface OutputFileOpenerDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly runtime: Ro<Runtime>;
}
