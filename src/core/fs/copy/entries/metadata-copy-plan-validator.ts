import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';

/** Metadata-backed copy plan validator for destination directories and inodes. */
export class MetadataCopyPlanValidator {
  private readonly dependencies: Ro<MetadataCopyPlanValidatorDependencies>;

  public constructor(dependencies: Ro<MetadataCopyPlanValidatorDependencies>) {
    this.dependencies = dependencies;
  }

  public async destinationDirectory(full: string, sourceCount: number): Promise<boolean> {
    const stats = await this.dependencies.metadata.optionalLstat(full);
    const directory: boolean = stats?.isDirectory() ?? false;
    if (sourceCount > CollectionSizes.single && !directory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    return directory;
  }

  public sameInode(stats: Ro<Stats>, dev: number, ino: number): boolean {
    return this.dependencies.numbers.toNumber(stats.dev) === dev
      && this.dependencies.numbers.toNumber(stats.ino) === ino;
  }
}

/** Collaborators used by the metadata-backed copy plan validator. */
interface MetadataCopyPlanValidatorDependencies {
  readonly metadata: Ro<FileMetadataReader>;
  readonly numbers: Ro<NumericStatConverter>;
}
