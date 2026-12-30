import { expect, it } from 'vitest';
import { LinuxFilesystemIdReader } from '@/core/fs/paths/metadata/linux-filesystem-id-reader.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

const FSID_HIGH = 0xa47c23e9;

const FSID_HIGH_WORD_OFFSET = 0;

const FSID_LOW = 0x57fb14f2;

const FSID_HEX = 'a47c23e957fb14f2';

const FSID_OFFSET = 56;

const FSID_WORD_SIZE = 4;

const FSID_BYTES = 8;

const SUCCESS = 0;

const FAILURE = 1;

const CSTRING_TYPE = 1;

const I32_TYPE = 2;

const PTR_TYPE = 3;

const FFI_TYPES = {
  cstring: CSTRING_TYPE,
  i32: I32_TYPE,
  ptr: PTR_TYPE,
};

/**
 * Builds a fake Bun FFI module shape.
 *
 * @param ffiType The ffi type input.
 * @param dlopen The dlopen input.
 * @returns The resulting value.
 */
const makeModule = function makeModule(
  ffiType: unknown,
  dlopen: (library: string, definitions: Ro<Record<string, unknown>>) => unknown,
): object {
  const module: Record<string, unknown> = { dlopen };
  Object.defineProperty(
    module,
    'FFIType',
    { value: ffiType },
  );
  return module;
};

/**
 * Builds a reader over a fake Bun FFI module.
 *
 * @param dlopen The dlopen input.
 * @param ffiType The ffi type input.
 * @returns The resulting value.
 */
const makeReader = function makeReader(
  dlopen: (library: string, definitions: Ro<Record<string, unknown>>) => unknown,
  ffiType: unknown = FFI_TYPES,
): LinuxFilesystemIdReader {
  return new LinuxFilesystemIdReader(makeModule(ffiType, dlopen));
};

/**
 * Builds a fake dlopen result wrapping one statfs callable.
 *
 * @param statfs The statfs input.
 * @returns The resulting value.
 */
const makeOpened = function makeOpened(
  statfs: (path: Ro<Buffer>, buffer: Ro<Uint8Array>) => number,
): object {
  return { symbols: { statfs } };
};

/**
 * Writes a fixed fake f_fsid into a statfs output buffer.
 *
 * @param path The path input.
 * @param buffer The buffer input.
 * @returns The resulting value.
 */
const writeFsid = function writeFsid(
  path: Ro<Buffer>,
  buffer: Ro<Uint8Array>,
): number {
  expect(path.toString('utf8')).toBe('/tmp\0');
  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset + FSID_OFFSET,
    FSID_BYTES,
  );
  view.setUint32(
    FSID_HIGH_WORD_OFFSET,
    FSID_HIGH,
    true,
  );
  view.setUint32(
    FSID_WORD_SIZE,
    FSID_LOW,
    true,
  );
  return SUCCESS;
};

it('reads the fsid from the first available libc binding', (): void => {
  const reader = makeReader((library: string): object => {
    expect(library).toBe('libc.so.6');
    return makeOpened((path: Ro<Buffer>, buffer: Ro<Uint8Array>): number => writeFsid(path, buffer));
  });
  expect(reader.read('/tmp')).toBe(FSID_HEX);
});

it('falls back to libc.so and fails cleanly when statfs fails', (): void => {
  const reader = makeReader((library: string): object => {
    if (library === 'libc.so.6') {
      throw new Error('missing libc.so.6');
    }
    expect(library).toBe('libc.so');
    return makeOpened((path: Ro<Buffer>, buffer: Ro<Uint8Array>): number => {
      writeFsid(path, buffer);
      return FAILURE;
    });
  });
  expect(reader.read('/tmp')).toBeUndefined();
});

it('returns undefined when the Bun FFI module or binding is invalid', (): void => {
  expect(new LinuxFilesystemIdReader().read('/tmp')).toBeUndefined();
  const invalidModules: readonly unknown[] = [
    null,
    {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      dlopen: (): unknown => NO_VALUE,
    },
    makeModule(FFI_TYPES, (): unknown => NO_VALUE),
    makeModule(null, (): unknown => NO_VALUE),
    makeModule({}, (): unknown => NO_VALUE),
    makeModule({}, (): object => ({})),
    makeModule({}, (): object => ({ symbols: {} })),
  ];
  for (const module of invalidModules) {
    expect(new LinuxFilesystemIdReader(module).read('/tmp')).toBeUndefined();
  }
});

it('falls back across both libc candidates when each binding is invalid', (): void => {
  const calls: string[] = [];
  const reader = makeReader((library: string): unknown => {
    calls.push(library);
    return NO_VALUE;
  });
  expect(reader.read('/tmp')).toBeUndefined();
  expect(calls).toEqual(['libc.so.6', 'libc.so']);
});
