import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { TrashPathProvider } from './trash-path-provider.js';
import type { TrashPaths } from './trash-paths.js';

/** XDG home-trash directory resolver and creator. */
export class TrashPathResolver implements TrashPathProvider {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly nodePath: typeof path = path;

  public async ensure(runtime: Ro<Runtime>, directories: Ro<TrashPaths>): Promise<void> {
    try {
      await runtime.fs.mkdir(directories.files, { recursive: true });
      await runtime.fs.mkdir(directories.info, { recursive: true });
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }

  public resolve(runtime: Ro<Runtime>): TrashPaths {
    const environment: Readonly<Record<string, string | undefined>> = runtime.env;
    const dataHome: string = environment.XDG_DATA_HOME ?? this.nodePath.join(
      environment.HOME ?? runtime.homedir(),
      '.local',
      'share',
    );
    const root: string = this.nodePath.join(dataHome, 'Trash');
    return {
      files: this.nodePath.join(root, 'files'),
      info: this.nodePath.join(root, 'info'),
      root,
    };
  }
}
