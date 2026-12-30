import { CollectionSizes } from '@/core/collection-sizes.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import type { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type {
  PermissionBitsResolver as PosixPermissionBitsResolver,
} from '@/core/fs/mode/posix/permission-bits-resolver.js';
import type { WhoMaskResolver as PosixWhoMaskResolver } from '@/core/fs/mode/posix/who-mask-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';

const CLAUSE_PATTERN: RegExp = /^(?<who>[ugoa]*)(?<op>[+\-=])(?<permissions>.*)$/u;

interface ClauseParts {
  readonly operator: string;
  readonly permissions: string;
  readonly who: string;
}

/**
 * POSIX symbolic clause applier using injected collaborators.
 */
export class ModeClauseApplier {
  private readonly clausePattern: RegExp = CLAUSE_PATTERN;

  private readonly dependencies: Ro<PosixModeClauseApplierDependencies>;

  /**
   * Creates the mode clause applier instance.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<PosixModeClauseApplierDependencies>) {
    this.dependencies = dependencies;
  }

  /**
   * Applies the configured value.
   *
   * @param clause The clause input.
   * @param result The result input.
   * @param isDirectory The is directory input.
   * @param umask The umask input.
   * @param mode The mode input.
   * @returns The resulting value.
   */
  public apply(
    clause: string,
    result: number,
    isDirectory: boolean,
    umask: number,
    mode: string,
  ): number {
    const parts: ClauseParts = this.parseClause(clause, mode);
    if (parts.permissions.length === CollectionSizes.empty && parts.operator !== '=') {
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

  /**
   * Applies the operator.
   *
   * @param result The result input.
   * @param operator The operator input.
   * @param whoMask The who mask input.
   * @param bits The bits input.
   * @returns The resulting value.
   */
  private applyOperator(
    result: number,
    operator: string,
    whoMask: number,
    bits: number,
  ): number {
    if (operator === '+') {
      return this.dependencies.bitwise.or(result, bits);
    }
    if (operator === '-') {
      return this.dependencies.bitwise.and(
        result,
        this.dependencies.bitwise.complement(bits, FileModeMasks.fullPermissions),
      );
    }
    return this.dependencies.bitwise.or(
      this.dependencies.bitwise.and(
        result,
        this.dependencies.bitwise.complement(whoMask, FileModeMasks.fullPermissions),
      ),
      bits,
    );
  }

  /**
   * Handles the clause bits operation.
   *
   * @param parts The parts input.
   * @param result The result input.
   * @param isDirectory The is directory input.
   * @param mode The mode input.
   * @param umask The umask input.
   * @returns The resulting value.
   */
  private clauseBits(
    parts: Ro<ClauseParts>,
    result: number,
    isDirectory: boolean,
    mode: string,
    umask: number,
  ): number {
    const whoMask: number = this.dependencies.whoMasks.mask(parts.who, umask);
    const bits: number = this.dependencies.permissionBits.resolve({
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

  /**
   * Parses the clause.
   *
   * @param clause The clause input.
   * @param mode The mode input.
   * @returns The resulting value.
   */
  private parseClause(clause: string, mode: string): ClauseParts {
    const match: RegExpExecArray | null = this.clausePattern.exec(clause);
    if (match === null) {
      throw new FsError(`Invalid mode: ${mode}`, 'invalid');
    }
    const groups: Record<string, string> = this.dependencies.regexGroups.match(match);
    return {
      operator: this.dependencies.regexGroups.text(
        groups,
        'op',
        '',
      ),
      permissions: this.dependencies.regexGroups.text(
        groups,
        'permissions',
        '',
      ),
      who: this.dependencies.regexGroups.text(
        groups,
        'who',
        '',
      ),
    };
  }
}

/**
 * Collaborators used by the POSIX symbolic mode clause applier.
 */
interface PosixModeClauseApplierDependencies {
  readonly bitwise: Ro<IntegerBitwiseOperations>;
  readonly permissionBits: Ro<PosixPermissionBitsResolver>;
  readonly regexGroups: Ro<NamedRegexGroups>;
  readonly whoMasks: Ro<PosixWhoMaskResolver>;
}
