import * as path from 'node:path';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { ProbeExecutable } from '../execution/probe-executable.js';
import type { ResolvedExecutable } from '../execution/resolved-executable.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

/** Resolves an executable name through command paths and the runtime PATH. */
export class Executable extends RuntimeService {
  private readonly probe: ProbeExecutable;

  public constructor(runtime: Ro<Runtime>, probe: ProbeExecutable) {
    super(runtime);
    this.probe = probe;
  }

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
