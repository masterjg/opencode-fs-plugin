import type { BitwiseOperations } from '../../support/bitwise/bitwise-operations.js';
import { EIGHT } from '../../support/numbers/eight.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { ModeClauseApplier } from './mode-clause-applier.js';
import type { ModeParser } from './mode-parser.js';
import type { Ro } from '../../support/readonly/ro.js';
import { ZERO } from '../../support/numbers/zero.js';

const OCTAL_7777 = 0o7777;
const OCTAL_PATTERN: RegExp = /^[0-7]{3,4}$/u;

/** Default octal and symbolic mode parser backed by injected collaborators. */
export class DefaultModeParser implements ModeParser {
  private readonly bitwise: Ro<BitwiseOperations>;

  private readonly clauses: ModeClauseApplier;

  private readonly modeMask: number = OCTAL_7777;

  private readonly octalPattern: RegExp = OCTAL_PATTERN;

  private readonly radix: number = EIGHT;

  private readonly zero: number = ZERO;

  public constructor(bitwise: Ro<BitwiseOperations>, clauses: ModeClauseApplier) {
    this.bitwise = bitwise;
    this.clauses = clauses;
  }

  public parse(mode: string, base: number, isDirectory: boolean, umask: number): number {
    if (mode.length === this.zero) {
      throw new FsError('mode is empty.', 'invalid');
    }
    if (this.octalPattern.test(mode)) {
      return Number.parseInt(mode, this.radix);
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
