import * as path from 'node:path';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { ProbeExecutable } from '@/tools/system/command/execution/probe-executable.js';
import type { ResolvedExecutable } from '@/tools/system/command/execution/resolved-executable.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

/**
 * Resolves an executable name through command paths and the runtime PATH.
 */
export class Executable extends RuntimeService {
  private readonly probe: ProbeExecutable;

  /**
   * Creates the executable instance.
   *
   * @param runtime The runtime input.
   * @param probe The probe input.
   */
  public constructor(runtime: Ro<Runtime>, probe: ProbeExecutable) {
    super(runtime);
    this.probe = probe;
  }

  /**
   * Resolves the configured value.
   *
   * @param command The command input.
   * @param commandPaths The command paths input.
   * @returns The resulting value.
   */
  public async resolve(
    command: string,
    commandPaths?: readonly string[],
  ): Promise<ResolvedExecutable> {
    const directories: string[] = [
      ...commandPaths ?? [],
      ...(this.runtime.env.PATH ?? '').split(path.delimiter)
        .filter((entry: string): boolean => entry.length > CollectionSizes.empty),
    ];
    return await this.probe.probe(
      command,
      directories,
      SequenceIndexes.first,
    );
  }
}
