import { CollectionSizes } from '@/core/collection-sizes.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';

/**
 * Metadata-backed copy plan validator for destination directories and inodes.
 */
export class MetadataCopyPlanValidator {
  private readonly dependencies: Ro<MetadataCopyPlanValidatorDependencies>;

  /**
   * Creates the metadata copy plan validator instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<MetadataCopyPlanValidatorDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Handles the destination directory operation.
   *
   * @param full The full input.
   * @param sourceCount The source count input.
   * @returns The resulting value.
   */
  public async destinationDirectory(full: string, sourceCount: number): Promise<boolean> {
    const stats = await this.dependencies.metadata.optionalLstat(full);
    const directory: boolean = stats?.isDirectory() ?? false;
    if (sourceCount > CollectionSizes.single && !directory) {
      throw new FsError('Multiple sources require an existing directory destination.', 'not-directory');
    }
    return directory;
  }

  /**
   * Handles the same inode operation.
   *
   * @param stats The stats input.
   * @param dev The dev input.
   * @param ino The ino input.
   * @returns The resulting value.
   */
  public sameInode(stats: Ro<Stats>, dev: number, ino: number): boolean {
    return this.dependencies.numbers.toNumber(stats.dev) === dev
      && this.dependencies.numbers.toNumber(stats.ino) === ino;
  }
}

/**
 * Collaborators used by the metadata-backed copy plan validator.
 */
interface MetadataCopyPlanValidatorDependencies {
  readonly metadata: Ro<FileMetadataReader>;
  readonly numbers: Ro<NumericStatConverter>;
}
