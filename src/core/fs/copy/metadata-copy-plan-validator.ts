import type { CopyPlanValidating } from './copy-plan-validating.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { MetadataCopyPlanValidatorDependencies } from './metadata-copy-plan-validator-dependencies.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Metadata-backed copy plan validator for destination directories and inodes. */
export class MetadataCopyPlanValidator implements CopyPlanValidating {
  private readonly dependencies: Ro<MetadataCopyPlanValidatorDependencies>;

  public constructor(dependencies: Ro<MetadataCopyPlanValidatorDependencies>) {
    this.dependencies = dependencies;
  }

  public async destinationDirectory(full: string, sourceCount: number): Promise<boolean> {
    const stats = await this.dependencies.metadata.optionalLstat(full);
    const directory: boolean = stats?.isDirectory() ?? false;
    if (sourceCount > ONE && !directory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    return directory;
  }

  public sameInode(stats: Ro<Stats>, dev: number, ino: number): boolean {
    return this.dependencies.numbers.toNumber(stats.dev) === dev
      && this.dependencies.numbers.toNumber(stats.ino) === ino;
  }
}
