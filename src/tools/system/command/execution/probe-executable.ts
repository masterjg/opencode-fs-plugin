import * as path from 'node:path';
import { constants as fsConstants, type Stats } from 'node:fs';
import { FsError } from '@/core/errors/fs-error.js';
import type { ResolvedExecutable } from '@/tools/system/command/execution/resolved-executable.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Probes executable directories until a regular executable file is found.
 */
export class ProbeExecutable extends RuntimeService {
  /**
   * Handles the probe operation.
   *
   * @param command The command input.
   * @param directories The directories input.
   * @param index The index input.
   * @returns The resulting value.
   */
  public async probe(
    command: string,
    directories: readonly string[],
    index: number,
  ): Promise<ResolvedExecutable> {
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
          index + SequenceIndexes.next,
        );
      }
      return { path: candidate, real: await this.runtime.fs.realpath(candidate) };
    } catch {
      return await this.probe(
        command,
        directories,
        index + SequenceIndexes.next,
      );
    }
  }
}
