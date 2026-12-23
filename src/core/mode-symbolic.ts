import { EIGHT, ZERO } from './numbers.js';
import {
  OCTAL_022,
  OCTAL_7777,
} from './numbers-base.js';
import { applyClause } from './mode-symbolic-clauses.js';
import { bitwiseAnd } from './bitwise.js';
import { FsError } from './errors.js';

/** Default umask for symbolic mode evaluation. */
const DEFAULT_UMASK: number = OCTAL_022;

/**
 * Parses an octal or symbolic chmod mode.
 * @param mode - Mode text.
 * @param base - Starting mode for symbolic expressions.
 * @param isDirectory - Whether the target is a directory.
 * @param umask - Process umask.
 * @returns Numeric mode.
 */
export const parseMode = (mode: string, base: number, isDirectory: boolean, umask: number = DEFAULT_UMASK): number => {
  if (mode.length === ZERO) {
    throw new FsError('mode is empty.', 'invalid');
  }
  if ((/^[0-7]{3,4}$/u).test(mode)) {
    return Number.parseInt(mode, EIGHT);
  }
  let result: number = bitwiseAnd(base, OCTAL_7777);
  for (const clause of mode.split(',')) {
    result = applyClause(
      clause,
      result,
      isDirectory,
      umask,
      mode,
    );
  }
  return bitwiseAnd(result, OCTAL_7777);
};
