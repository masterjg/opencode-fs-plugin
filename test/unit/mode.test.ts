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
import { FsError } from '../../src/core/errors.js';
import { mv } from '../magic-numbers.js';

const parseCase = function parseCase(group: ParseGroup): () => void {
  return (): void => {
    for (const [
      input,
      base,
      execute,
      expected,
    ] of group[mv('magic1')]) {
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
    mv('magic0o644'),
    false,
    mv('magic0o022'),
  )).toBe(mv('magic0o755'));
  expect(parseMode(
    'a-w',
    mv('magic0o666'),
    false,
  )).toBe(mv('magic0o444'));
};

const formatCase = function formatCase(): void {
  for (const [index, code] of FORMAT_CODES.entries()) {
    expect(formatMode(code)).toBe(FORMAT_TEXT[index]);
  }
  expect(formatOctalMode(mv('magic0o644'))).toBe('0644');
};

const rejectCase = (): void => {
  for (const [input, throws] of INVALID) {
    const run: () => number = (): number => parseMode(
      input,
      mv('magic0o644'),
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
    it(group[mv('magic0')], parseCase(group));
  }
  it('applies the umask when who is omitted', umaskCase);
  it('formats modes', formatCase);
  it('rejects invalid modes', rejectCase);
});
