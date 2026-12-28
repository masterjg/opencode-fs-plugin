import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { FindTrashPathProvider } from './find-trash-path-provider.js';
import type { FindTrashPaths } from './find-trash-paths.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const DATA_SEGMENTS: readonly string[] = ['.local', 'share'];
const TRASH_ROOT_NAME = 'Trash';

/** XDG home-trash directory resolver and creator. */
export class ResolveFindTrashPath implements FindTrashPathProvider {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly rootName: string = TRASH_ROOT_NAME;

  private readonly segments: readonly string[] = DATA_SEGMENTS;

  /** Resolves the trash root, checks trust, and creates the layout. */
  public async prepare(
    runtime: Ro<Runtime>,
    assertTrusted: (resources: readonly string[]) => Promise<void>,
  ): Promise<FindTrashPaths> {
    const root: string = this.resolveRoot(runtime);
    await assertTrusted([`${root}/*`]);
    return await this.createLayout(runtime, root);
  }

  /** Resolves the XDG data-home trash root path. */
  public resolveRoot(runtime: Ro<Runtime>): string {
    const home: string = runtime.env.HOME ?? runtime.homedir();
    const dataHome: string = runtime.env.XDG_DATA_HOME
      ?? path.join(home, ...this.segments);
    return path.join(dataHome, this.rootName);
  }

  /** Creates the trash files and info directories under a resolved root. */
  private async createLayout(runtime: Ro<Runtime>, root: string): Promise<FindTrashPaths> {
    const directories: FindTrashPaths = {
      files: path.join(root, 'files'),
      info: path.join(root, 'info'),
      root,
    };
    const targets: readonly string[] = [directories.files, directories.info];
    try {
      await Promise.all(targets.map(async (target: string): Promise<void> => {
        await runtime.fs.mkdir(target, { recursive: true });
      }));
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
    return directories;
  }
}
