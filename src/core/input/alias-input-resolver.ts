import type { ExpressionsInput } from './expressions-input.js';
import type { FilesInput } from './files-input.js';
import { FsError } from '../support/errors/fs-error.js';
import type { InputAliasResolving } from './input-alias-resolving.js';
import { NO_VALUE } from '../support/absent/no-value.js';
import type { PathInput } from './path-input.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SourcesInput } from './sources-input.js';
import { ZERO } from '../support/numbers/zero.js';

/** Resolves singular and plural input aliases with Linux-style validation. */
export class AliasInputResolver implements InputAliasResolving {
  private readonly absent: undefined = NO_VALUE;

  private readonly zero: number = ZERO;

  public directoryPaths(input: Ro<PathInput>): string[] {
    if (typeof input.path !== 'undefined' && typeof input.paths !== 'undefined') {
      throw new FsError('mkdir accepts path or paths, not both', 'invalid');
    }
    const paths: string[] | undefined = this.aliasList(input.path, input.paths);
    if (typeof paths === 'undefined' || paths.length === this.zero) {
      throw new FsError('mkdir needs path or paths', 'invalid');
    }
    return [...paths];
  }

  public expressionsFrom(input: Ro<ExpressionsInput>): string[] {
    return this.aliasList(input.expression, input.expressions) ?? [];
  }

  public filesFrom(input: Ro<FilesInput>): string[] | undefined {
    if (typeof input.files === 'undefined') {
      return this.aliasList(input.path, input.paths);
    }
    return [...input.files];
  }

  public pathsFrom(input: Ro<PathInput>): string[] | undefined {
    return this.aliasList(input.path, input.paths);
  }

  public requiredPaths(input: Ro<PathInput>, tool: string): string[] {
    const paths: string[] | undefined = this.aliasList(input.path, input.paths);
    if (typeof paths === 'undefined' || paths.length === this.zero) {
      throw new FsError(`${tool} needs paths: [...]`, 'invalid');
    }
    return [...paths];
  }

  public sourcesFrom(input: Ro<SourcesInput>): string[] {
    return this.aliasList(input.source, input.sources) ?? [];
  }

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
