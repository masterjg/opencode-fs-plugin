import { expect, it } from 'vitest';
import {
  FORMAT_CASES,
  INVALID_CASES,
  MODE_1777,
  MODE_2755,
  MODE_644,
  MODE_666,
  MODE_755,
  MODE_777,
  PARSE_CASES,
  SAFE_DIRECTORY_CASES,
  SAFE_MODE_CASES,
  UMASK_PARSE_CASES,
  withModeCodec,
} from '@support/fs/mode-support.js';
import { OCTAL_022 } from '@/core/support/numbers/octal-022.js';
import { whoMaskFor } from '@/core/fs/mode/who-mask-for.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('parses octal and symbolic modes', async (): Promise<void> => {
  await withModeCodec((codec): void => {
    for (const [
      mode,
      base,
      isDirectory,
      expected,
    ] of PARSE_CASES) {
      expect(codec.parse(
        mode,
        base,
        isDirectory,
      )).toBe(expected);
    }
    for (const [
      mode,
      base,
      isDirectory,
      umask,
      expected,
    ] of UMASK_PARSE_CASES) {
      expect(codec.parse(
        mode,
        base,
        isDirectory,
        umask,
      )).toBe(expected);
    }
  });
});

it('rejects or accepts edge-case mode strings', async (): Promise<void> => {
  await withModeCodec((codec): void => {
    for (const [mode, throws] of INVALID_CASES) {
      const run: () => number = (): number => codec.parse(
        mode,
        MODE_644,
        false,
      );
      if (throws) {
        expect(run).toThrow();
      } else {
        expect(run).not.toThrow();
      }
    }
    expect((): number => codec.parse(
      'u+q',
      MODE_644,
      false,
    )).toThrow(/Invalid mode/u);
  });
});

it('formats and octal-formats mode values', async (): Promise<void> => {
  await withModeCodec((codec): void => {
    for (const [mode, expected] of FORMAT_CASES) {
      expect(codec.format(mode)).toBe(expected);
    }
    expect(codec.formatOctal(MODE_644)).toBe('0644');
    expect(codec.formatOctal(MODE_2755)).toBe('2755');
  });
});

it('masks safe file and directory modes with explicit and runtime umasks', async (): Promise<void> => {
  await withModeCodec((codec, runtime): void => {
    for (const [
      mode,
      umask,
      expected,
    ] of SAFE_MODE_CASES) {
      expect(codec.safeMode(mode, umask)).toBe(expected);
    }
    for (const [
      mode,
      umask,
      expected,
    ] of SAFE_DIRECTORY_CASES) {
      expect(codec.safeDirectoryMode(mode, umask)).toBe(expected);
    }
    const processUmask: number = runtime.umask();
    expect(codec.safeMode(MODE_666)).toBe(codec.safeMode(MODE_666, processUmask));
    expect(codec.safeDirectoryMode(MODE_1777)).toBe(codec.safeDirectoryMode(MODE_1777, processUmask));
  });
});

it('resolves who masks including unknown selectors', (): void => {
  expect(whoMaskFor('', OCTAL_022)).toBe(MODE_755);
  expect(whoMaskFor('ugo', OCTAL_022)).toBe(MODE_777);
  expect(whoMaskFor('z', OCTAL_022)).toBe(ZERO);
});
