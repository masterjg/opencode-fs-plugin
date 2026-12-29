import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { FileModeMasks } from '../file-mode-masks.js';
import { FsError } from '../../../support/errors/fs-error.js';
import type { IntegerBitwiseOperations } from '../../../support/integer-bitwise-operations.js';
import { NumberRadices } from '@/core/support/number-radices.js';
import type { ModeClauseApplier as PosixModeClauseApplier } from './mode-clause-applier.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const MODE_OCTAL_PATTERN: RegExp = /^[0-7]{3,4}$/u;

/** POSIX octal and symbolic mode parser backed by injected collaborators. */
export class ModeParser {
  private readonly bitwise: Ro<IntegerBitwiseOperations>;

  private readonly clauses: Ro<PosixModeClauseApplier>;

  private readonly modeMask: number = FileModeMasks.fullPermissions;

  private readonly octalPattern: RegExp = MODE_OCTAL_PATTERN;

  private readonly octalRadix: number = NumberRadices.octal;

  public constructor(bitwise: Ro<IntegerBitwiseOperations>, clauses: Ro<PosixModeClauseApplier>) {
    this.bitwise = bitwise;
    this.clauses = clauses;
  }

  public parse(mode: string, base: number, isDirectory: boolean, umask: number): number {
    if (mode.length === CollectionSizes.empty) {
      throw new FsError('mode is empty.', 'invalid');
    }
    if (this.octalPattern.test(mode)) {
      return Number.parseInt(mode, this.octalRadix);
    }
    let result: number = this.bitwise.and(base, this.modeMask);
    for (const clause of mode.split(',')) {
      result = this.clauses.apply(
        clause,
        result,
        isDirectory,
        umask,
        mode,
      );
    }
    return this.bitwise.and(result, this.modeMask);
  }
}
