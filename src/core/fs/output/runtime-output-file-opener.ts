import type { FileHandle } from 'node:fs/promises';
import { constants as fsConstants } from 'node:fs';
import type { OutputFileOpener } from './output-file-opener.js';
import type { OutputFileOpenerDependencies } from './output-file-opener-dependencies.js';
import type { Ro } from '../../support/readonly/ro.js';

/** Runtime-backed output opener using no-follow create flags. */
export class RuntimeOutputFileOpener implements OutputFileOpener {
  private readonly dependencies: Ro<OutputFileOpenerDependencies>;

  public constructor(dependencies: Ro<OutputFileOpenerDependencies>) {
    this.dependencies = dependencies;
  }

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
