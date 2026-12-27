import * as path from 'node:path';
import { constants as fsConstants, type Stats } from 'node:fs';
import type { Executable } from './executable.js';
import type { ExecutableProber } from './executable-prober.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Probes executable directories until a regular executable file is found. */
export class ProbeExecutable implements ExecutableProber {
  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  public async probe(
    command: string,
    directories: readonly string[],
    index: number,
  ): Promise<Executable> {
    const directory: string | undefined = directories[index];
    if (typeof directory === 'undefined') {
      throw new FsError(`exec command not found: "${command}"`, 'not-found');
    }
    const candidate: string = path.join(directory, command);
    try {
      await this.runtime.fs.access(candidate, fsConstants.X_OK);
      const stats: Stats = await this.runtime.fs.stat(candidate);
      if (!stats.isFile()) {
        return await this.probe(
          command,
          directories,
          index + ONE,
        );
      }
      return { path: candidate, real: await this.runtime.fs.realpath(candidate) };
    } catch {
      return await this.probe(
        command,
        directories,
        index + ONE,
      );
    }
  }
}
