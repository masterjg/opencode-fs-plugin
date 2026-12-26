import type { BitwiseOperations } from '../../support/bitwise/bitwise-operations.js';
import { FsError } from '../../support/errors/fs-error.js';
import type { ModeClauseApplier } from './mode-clause-applier.js';
import type { PermissionBitsResolver } from './permission-bits-resolver.js';
import type { RegexGroups } from '../../support/regex/regex-groups.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { WhoMaskResolver } from './who-mask-resolver.js';
import { ZERO } from '../../support/numbers/zero.js';

const CLAUSE_PATTERN: RegExp = /^(?<who>[ugoa]*)(?<op>[+\-=])(?<permissions>.*)$/u;
const OCTAL_7777 = 0o7777;

interface ClauseParts {
  readonly operator: string;
  readonly permissions: string;
  readonly who: string;
}

/** Default symbolic clause applier using injected collaborators. */
export class DefaultModeClauseApplier implements ModeClauseApplier {
  private readonly bitwise: Ro<BitwiseOperations>;

  private readonly clausePattern: RegExp = CLAUSE_PATTERN;

  private readonly permissionBits: PermissionBitsResolver;

  private readonly regexGroups: Ro<RegexGroups>;

  private readonly whoMasks: WhoMaskResolver;

  private readonly zero: number = ZERO;

  public constructor(
    bitwise: Ro<BitwiseOperations>,
    regexGroups: Ro<RegexGroups>,
    whoMasks: WhoMaskResolver,
    permissionBits: PermissionBitsResolver,
  ) {
    this.bitwise = bitwise;
    this.permissionBits = permissionBits;
    this.regexGroups = regexGroups;
    this.whoMasks = whoMasks;
  }

  public apply(
    clause: string,
    result: number,
    isDirectory: boolean,
    umask: number,
    mode: string,
  ): number {
    const parts: ClauseParts = this.parseClause(clause, mode);
    if (parts.permissions.length === this.zero && parts.operator !== '=') {
      return result;
    }
    return this.clauseBits(
      parts,
      result,
      isDirectory,
      mode,
      umask,
    );
  }

  private applyOperator(
    result: number,
    operator: string,
    whoMask: number,
    bits: number,
  ): number {
    if (operator === '+') {
      return this.bitwise.or(result, bits);
    }
    if (operator === '-') {
      return this.bitwise.and(result, this.bitwise.complement(bits, OCTAL_7777));
    }
    return this.bitwise.or(
      this.bitwise.and(result, this.bitwise.complement(whoMask, OCTAL_7777)),
      bits,
    );
  }

  private clauseBits(
    parts: Ro<ClauseParts>,
    result: number,
    isDirectory: boolean,
    mode: string,
    umask: number,
  ): number {
    const whoMask: number = this.whoMasks.mask(parts.who, umask);
    const bits: number = this.permissionBits.resolve({
      current: result,
      isDirectory,
      mode,
      permissions: parts.permissions,
      who: parts.who,
      whoMask,
    });
    return this.applyOperator(
      result,
      parts.operator,
      whoMask,
      bits,
    );
  }

  private parseClause(clause: string, mode: string): ClauseParts {
    const match: RegExpExecArray | null = this.clausePattern.exec(clause);
    if (match === null) {
      throw new FsError(`Invalid mode: ${mode}`, 'invalid');
    }
    const groups: Record<string, string> = this.regexGroups.match(match);
    return {
      operator: this.regexGroups.text(
        groups,
        'op',
        '',
      ),
      permissions: this.regexGroups.text(
        groups,
        'permissions',
        '',
      ),
      who: this.regexGroups.text(
        groups,
        'who',
        '',
      ),
    };
  }
}
