import type { BitwiseOperations } from '../../support/bitwise/bitwise-operations.js';
import type { PermissionBitsResolver } from './permission-bits-resolver.js';
import type { RegexGroups } from '../../support/regex/regex-groups.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { WhoMaskResolver } from './who-mask-resolver.js';

/** Collaborators used by the POSIX symbolic mode clause applier. */
export interface PosixModeClauseApplierDependencies {
  readonly bitwise: Ro<BitwiseOperations>;
  readonly permissionBits: PermissionBitsResolver;
  readonly regexGroups: Ro<RegexGroups>;
  readonly whoMasks: WhoMaskResolver;
}
