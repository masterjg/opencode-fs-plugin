import { ONE } from '../numbers/one.js';
import { ZERO } from '../numbers/zero.js';

/** Splits text into lines, removing one trailing newline artifact. */
export const splitLines = function splitLines(input: string): string[] {
  if (input.length === ZERO) {
    return [];
  }
  const lines: string[] = input.split('\n');
  if (lines.length > ZERO && lines.at(-ONE) === '') {
    lines.pop();
  }
  return lines;
};
