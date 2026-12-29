import * as path from 'node:path';
import type { FsCallRunner } from '../../fs/paths/operations/fs-call-runner.js';
import { FsError } from '../../support/errors/fs-error.js';
import { ONE } from '../../support/numbers/digits/one.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Runtime } from '../../runtime/runtime.js';
import type { Stats } from 'node:fs';
import { ZERO } from '../../support/numbers/digits/zero.js';

const OCTAL_700 = 0o700;

/** Prepares job directories while rejecting symlinked or non-directory components. */
export class SymlinkSafeJobDirectoryPreparer {
  private readonly dependencies: Ro<JobDirectoryPreparerDependencies>;

  public constructor(dependencies: Ro<JobDirectoryPreparerDependencies>) {
    this.dependencies = dependencies;
  }

  public async prepare(directory: string): Promise<void> {
    const absolute: string = path.resolve(directory);
    const root: string = path.parse(absolute).root;
    if (absolute === root) {
      throw new FsError(
        `job directory must not be the filesystem root: ${absolute}`,
        'invalid',
      );
    }
    if (await this.missingComponents(root, absolute)) {
      await this.dependencies.calls.run(async (): Promise<void> => {
        await this.dependencies.runtime.fs.mkdir(absolute, {
          mode: OCTAL_700,
          recursive: true,
        });
      });
    }
    await this.dependencies.calls.run(async (): Promise<void> => {
      await this.dependencies.runtime.fs.chmod(absolute, OCTAL_700);
    });
  }

  private async componentExists(current: string): Promise<boolean> {
    let stats: Stats;
    try {
      stats = await this.dependencies.calls.run(
        async (): Promise<Stats> => await this.dependencies.runtime.fs.lstat(current),
        'access',
      );
    } catch (error: unknown) {
      if (FsError.is(error) && error.code === 'not-found') {
        return false;
      }
      throw error;
    }
    if (stats.isSymbolicLink()) {
      throw new FsError(`job directory must not contain a symbolic link: ${current}`, 'invalid');
    }
    if (!stats.isDirectory()) {
      throw new FsError(`job directory component is not a directory: ${current}`, 'not-directory');
    }
    return true;
  }

  private async missingAt(
    current: string,
    parts: readonly string[],
    index: number,
  ): Promise<boolean> {
    const part: string | undefined = parts[index];
    if (typeof part === 'undefined') {
      return false;
    }
    const next: string = path.join(current, part);
    if (!await this.componentExists(next)) {
      return true;
    }
    return await this.missingAt(
      next,
      parts,
      index + ONE,
    );
  }

  private async missingComponents(root: string, absolute: string): Promise<boolean> {
    const parts: string[] = path.relative(root, absolute).split(path.sep);
    return await this.missingAt(
      root,
      parts,
      ZERO,
    );
  }
}

/** Collaborators required by the symlink-safe job directory preparer. */
interface JobDirectoryPreparerDependencies {
  readonly calls: Ro<FsCallRunner>;
  readonly runtime: Ro<Runtime>;
}
