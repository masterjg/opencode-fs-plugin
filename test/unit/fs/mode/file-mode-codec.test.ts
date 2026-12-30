import { expect, it } from 'vitest';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { support as modeSupport } from '@support/fs/mode/support.js';
import { WhoMaskResolver as PosixWhoMaskResolver } from '@/core/fs/mode/posix/who-mask-resolver.js';

const NO_PERMISSIONS = 0;

it('parses octal and symbolic modes', async (): Promise<void> => {
  await modeSupport.withModeCodec((codec): void => {
    for (const [
      mode,
      base,
      isDirectory,
      expected,
    ] of modeSupport.parseCases) {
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
    ] of modeSupport.umaskParseCases) {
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
  await modeSupport.withModeCodec((codec): void => {
    for (const [mode, throws] of modeSupport.invalidCases) {
      /**
       * Runs the configured value.
       *
       * @returns The resulting value.
       */
      const run: () => number = (): number => codec.parse(
        mode,
        modeSupport.mode644,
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
      modeSupport.mode644,
      false,
    )).toThrow(/Invalid mode/u);
  });
});

it('formats and octal-formats mode values', async (): Promise<void> => {
  await modeSupport.withModeCodec((codec): void => {
    for (const [mode, expected] of modeSupport.formatCases) {
      expect(codec.format(mode)).toBe(expected);
    }
    expect(codec.formatOctal(modeSupport.mode644)).toBe('0644');
    expect(codec.formatOctal(modeSupport.mode2755)).toBe('2755');
  });
});

it('masks safe file and directory modes with explicit and runtime umasks', async (): Promise<void> => {
  await modeSupport.withModeCodec((codec, runtime): void => {
    for (const [
      mode,
      umask,
      expected,
    ] of modeSupport.safeModeCases) {
      expect(codec.safeMode(mode, umask)).toBe(expected);
    }
    for (const [
      mode,
      umask,
      expected,
    ] of modeSupport.safeDirectoryCases) {
      expect(codec.safeDirectoryMode(mode, umask)).toBe(expected);
    }
    const processUmask: number = runtime.umask();
    expect(codec.safeMode(modeSupport.mode666)).toBe(codec.safeMode(modeSupport.mode666, processUmask));
    expect(codec.safeDirectoryMode(modeSupport.mode1777)).toBe(
      codec.safeDirectoryMode(modeSupport.mode1777, processUmask),
    );
  });
});

it('resolves who masks including unknown selectors', (): void => {
  const resolver = new PosixWhoMaskResolver(new IntegerBitwiseOperations());
  expect(resolver.mask('', FileModeMasks.defaultUmask)).toBe(modeSupport.mode755);
  expect(resolver.mask('ugo', FileModeMasks.defaultUmask)).toBe(modeSupport.mode777);
  expect(resolver.mask('z', FileModeMasks.defaultUmask)).toBe(NO_PERMISSIONS);
});
