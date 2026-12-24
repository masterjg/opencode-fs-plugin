import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  FORMAT_CODES,
  FORMAT_TEXT,
  INVALID,
  PARSE,
  type ParseGroup,
} from './mode-data.js';
import {
  formatMode,
  formatOctalMode,
  parseMode,
} from '../../src/core/mode.js';
import {
  OCTAL_022,
  OCTAL_444,
  OCTAL_644,
  OCTAL_666,
  OCTAL_755,
} from '../../src/core/numbers-base.js';
import { ONE, ZERO } from '../../src/core/numbers.js';
import { FsError } from '../../src/core/errors.js';

const parseCase = function parseCase(group: ParseGroup): () => void {
  return (): void => {
    for (const [
      input,
      base,
      execute,
      expected,
    ] of group[ONE]) {
      expect(parseMode(
        input,
        base,
        execute,
      )).toBe(expected);
    }
  };
};

const umaskCase = (): void => {
  expect(parseMode(
    '+x',
    OCTAL_644,
    false,
    OCTAL_022,
  )).toBe(OCTAL_755);
  expect(parseMode(
    'a-w',
    OCTAL_666,
    false,
  )).toBe(OCTAL_444);
};

const formatCase = function formatCase(): void {
  for (const [index, code] of FORMAT_CODES.entries()) {
    expect(formatMode(code)).toBe(FORMAT_TEXT[index]);
  }
  expect(formatOctalMode(OCTAL_644)).toBe('0644');
};

const rejectCase = (): void => {
  for (const [input, throws] of INVALID) {
    const run: () => number = (): number => parseMode(
      input,
      OCTAL_644,
      false,
    );
    if (throws) {
      expect(run).toThrow(FsError);
    } else {
      expect(run).not.toThrow();
    }
  }
};

describe('mode parsing', (): void => {
  for (const group of PARSE) {
    it(group[ZERO], parseCase(group));
  }
  it('applies the umask when who is omitted', umaskCase);
  it('formats modes', formatCase);
  it('rejects invalid modes', rejectCase);
});
