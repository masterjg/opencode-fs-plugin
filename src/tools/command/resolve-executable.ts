import * as path from 'node:path';
import type { Executable } from './executable.js';
import type { ExecutableProber } from './executable-prober.js';
import type { ExecutableResolver } from './executable-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Resolves an executable name through command paths and the runtime PATH. */
export class ResolveExecutable implements ExecutableResolver {
  private readonly probe: Ro<ExecutableProber>;

  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>, probe: Ro<ExecutableProber>) {
    this.runtime = runtime;
    this.probe = probe;
  }

  public async resolve(
    command: string,
    commandPaths?: readonly string[],
  ): Promise<Executable> {
    const directories: string[] = [
      ...commandPaths ?? [],
      ...(this.runtime.env.PATH ?? '').split(path.delimiter)
        .filter((entry: string): boolean => entry.length > ZERO),
    ];
    return await this.probe.probe(
      command,
      directories,
      ZERO,
    );
  }
}
