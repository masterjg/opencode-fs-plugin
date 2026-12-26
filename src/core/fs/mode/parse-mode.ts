import { applyClause } from './apply-clause.js';
import { bitwiseAnd } from '../../support/bitwise/bitwise-and.js';
import { EIGHT } from '../../support/numbers/eight.js';
import { FsError } from '../../support/errors/fs-error.js';
import { ZERO } from '../../support/numbers/zero.js';

const OCTAL_7777 = 0o7777;

/** Parses an octal or comma-separated symbolic mode into permission bits. */
export const parseMode = function parseMode(
  mode: string,
  base: number,
  isDirectory: boolean,
  umask: number,
): number {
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
