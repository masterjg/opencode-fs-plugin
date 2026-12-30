import { NO_VALUE } from '@/core/no-value.js';
import { NumberRadices } from '@/core/number-radices.js';
import type { Ro } from '@/core/readonly/ro.js';

const BUN_FFI_MODULE = 'bun:ffi';

const LIBC_LIBRARIES: readonly string[] = ['libc.so.6', 'libc.so'];

const STATFS_SYMBOL = 'statfs';

const SYMBOLS_PROPERTY = 'symbols';

const DLOPEN_PROPERTY = 'dlopen';

const FFI_TYPE_PROPERTY = 'FFIType';

const CSTRING_TYPE = 'cstring';

const PTR_TYPE = 'ptr';

const I32_TYPE = 'i32';

const STATFS_BUFFER_SIZE = 120;

const FSID_HIGH_WORD_OFFSET = 0;

const FSID_OFFSET = 56;

const FSID_WORD_SIZE = 4;

const FSID_BYTES = 8;

const FSID_HIGH_MULTIPLIER = 4_294_967_296n;

const STATFS_SUCCESS = 0;

const NUL = '\0';

interface StatfsDefinition {
  readonly args: readonly unknown[];
  readonly returns: unknown;
}

interface StatfsDefinitions {
  readonly statfs: StatfsDefinition;
}

type NativeStatfs = (path: Ro<Buffer>, buffer: Ro<Uint8Array>) => unknown;
type BunFfiDlopen = (
  library: string,
  definitions: StatfsDefinitions,
) => unknown;

/**
 * Reads Linux statfs f_fsid through Bun's FFI runtime for GNU stat parity.
 */
export class LinuxFilesystemIdReader {
  private readonly binding: NativeStatfs | undefined;

  /**
   * Creates a reader from an optional Bun FFI module.
   *
   * @param module The module input.
   */
  public constructor(module: unknown = process.getBuiltinModule(BUN_FFI_MODULE)) {
    this.binding = LinuxFilesystemIdReader.resolveBinding(module);
  }

  /**
   * Reports whether a value is a Bun FFI dlopen function.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isDlopen(value: unknown): value is BunFfiDlopen {
    return typeof value === 'function';
  }

  /**
   * Reports whether a value is a native statfs callable.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isNativeStatfs(value: unknown): value is NativeStatfs {
    return typeof value === 'function';
  }

  /**
   * Reports whether a value is a non-null object.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null;
  }

  /**
   * Opens libc and extracts the native statfs symbol.
   *
   * @param dlopen The dlopen input.
   * @param library The library input.
   * @param definitions The definitions input.
   * @returns The resulting value.
   */
  private static openBinding(
    dlopen: BunFfiDlopen,
    library: string,
    definitions: StatfsDefinitions,
  ): NativeStatfs | undefined {
    try {
      const opened: unknown = dlopen(library, definitions);
      if (!LinuxFilesystemIdReader.isObject(opened)) {
        return NO_VALUE;
      }
      const symbols: unknown = Reflect.get(opened, SYMBOLS_PROPERTY);
      if (!LinuxFilesystemIdReader.isObject(symbols)) {
        return NO_VALUE;
      }
      const statfs: unknown = Reflect.get(symbols, STATFS_SYMBOL);
      return LinuxFilesystemIdReader.isNativeStatfs(statfs) ? statfs : NO_VALUE;
    } catch {
      return NO_VALUE;
    }
  }

  /**
   * Resolves the first available libc statfs binding.
   *
   * @param module The module input.
   * @returns The resulting value.
   */
  private static resolveBinding(module: unknown): NativeStatfs | undefined {
    if (!LinuxFilesystemIdReader.isObject(module)) {
      return NO_VALUE;
    }
    const dlopen: unknown = Reflect.get(module, DLOPEN_PROPERTY);
    const ffiType: unknown = Reflect.get(module, FFI_TYPE_PROPERTY);
    if (!LinuxFilesystemIdReader.isDlopen(dlopen) || !LinuxFilesystemIdReader.isObject(ffiType)) {
      return NO_VALUE;
    }
    const definitions: StatfsDefinitions = {
      statfs: {
        args: [
          Reflect.get(ffiType, CSTRING_TYPE),
          Reflect.get(ffiType, PTR_TYPE),
        ],
        returns: Reflect.get(ffiType, I32_TYPE),
      },
    };
    for (const library of LIBC_LIBRARIES) {
      const binding: NativeStatfs | undefined = LinuxFilesystemIdReader.openBinding(
        dlopen,
        library,
        definitions,
      );
      if (typeof binding !== 'undefined') {
        return binding;
      }
    }
    return NO_VALUE;
  }

  /**
   * Formats the filesystem ID as GNU stat prints it, or returns undefined.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  public read(full: string): string | undefined {
    const binding: NativeStatfs | undefined = this.binding;
    if (typeof binding === 'undefined') {
      return NO_VALUE;
    }
    const buffer: Uint8Array = new Uint8Array(STATFS_BUFFER_SIZE);
    const result: unknown = binding(Buffer.from(`${full}${NUL}`), buffer);
    if (result !== STATFS_SUCCESS) {
      return NO_VALUE;
    }
    const view: DataView = new DataView(
      buffer.buffer,
      buffer.byteOffset + FSID_OFFSET,
      FSID_BYTES,
    );
    const high: number = view.getUint32(FSID_HIGH_WORD_OFFSET, true);
    const low: number = view.getUint32(FSID_WORD_SIZE, true);
    const highPart: bigint = BigInt(high) * FSID_HIGH_MULTIPLIER;
    const combined: bigint = highPart + BigInt(low);
    return combined.toString(NumberRadices.hexadecimal);
  }
}
