import { CollectionSizes } from '@/core/collection-sizes.js';
import type { ExpressionsInput } from '@/core/input/expressions-input.js';
import type { FilesInput } from '@/core/input/files-input.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { PathInput } from '@/core/input/path-input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { SourcesInput } from '@/core/input/sources-input.js';

/**
 * Resolves singular and plural input aliases with Linux-style validation.
 */
export class AliasInputResolver {
  private readonly absent: undefined = NO_VALUE;

  /**
   * Handles the directory paths operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public directoryPaths(input: Ro<PathInput>): string[] {
    if (typeof input.path !== 'undefined' && typeof input.paths !== 'undefined') {
      throw new FsError('mkdir accepts path or paths, not both', 'invalid');
    }
    const paths: string[] | undefined = this.aliasList(input.path, input.paths);
    if (typeof paths === 'undefined' || paths.length === CollectionSizes.empty) {
      throw new FsError('mkdir needs path or paths', 'invalid');
    }
    return [...paths];
  }

  /**
   * Handles the expressions from operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public expressionsFrom(input: Ro<ExpressionsInput>): string[] {
    return this.aliasList(input.expression, input.expressions) ?? [];
  }

  /**
   * Handles the files from operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public filesFrom(input: Ro<FilesInput>): string[] | undefined {
    if (typeof input.files === 'undefined') {
      return this.aliasList(input.path, input.paths);
    }
    return [...input.files];
  }

  /**
   * Handles the paths from operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public pathsFrom(input: Ro<PathInput>): string[] | undefined {
    return this.aliasList(input.path, input.paths);
  }

  /**
   * Handles the required paths operation.
   *
   * @param input The input argument.
   * @param tool The tool input. Supplied by the caller.
   * @returns The resulting value.
   */
  public requiredPaths(input: Ro<PathInput>, tool: string): string[] {
    const paths: string[] | undefined = this.aliasList(input.path, input.paths);
    if (typeof paths === 'undefined' || paths.length === CollectionSizes.empty) {
      throw new FsError(`${tool} needs paths: [...]`, 'invalid');
    }
    return [...paths];
  }

  /**
   * Handles the sources from operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public sourcesFrom(input: Ro<SourcesInput>): string[] {
    return this.aliasList(input.source, input.sources) ?? [];
  }

  /**
   * Handles the alias list operation.
   *
   * @param singular The singular input. Supplied by the caller.
   * @param list The list input. Supplied by the caller.
   * @returns The resulting value.
   */
  private aliasList(
    singular: string | undefined,
    list: readonly string[] | undefined,
  ): string[] | undefined {
    if (typeof list === 'undefined') {
      return typeof singular === 'undefined' ? this.absent : [singular];
    }
    return [...list];
  }
}
