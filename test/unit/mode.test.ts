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
  magic0,
  magic0o022,
  magic0o444,
  magic0o644,
  magic0o666,
  magic0o755,
  magic1,
} from '../magic-numbers.js';
import { FsError } from '../../src/core/errors.js';

const parseCase = function parseCase(group: ParseGroup): () => void {
  return (): void => {
    for (const [
      input,
      base,
      execute,
      expected,
    ] of group[magic1]) {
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
    magic0o644,
    false,
    magic0o022,
  )).toBe(magic0o755);
  expect(parseMode(
    'a-w',
    magic0o666,
    false,
  )).toBe(magic0o444);
};

const formatCase = (): void => {
  for (const [index, code] of FORMAT_CODES.entries()) {
    expect(formatMode(code)).toBe(FORMAT_TEXT[index]);
  }
  expect(formatOctalMode(magic0o644)).toBe('0644');
};

const rejectCase = (): void => {
  for (const [input, throws] of INVALID) {
    const run: () => number = (): number => parseMode(
      input,
      magic0o644,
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
    it(group[magic0], parseCase(group));
  }
  it('applies the umask when who is omitted', umaskCase);
  it('formats modes', formatCase);
  it('rejects invalid modes', rejectCase);
});
