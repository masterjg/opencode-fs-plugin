import * as hex from './numbers-base.js';
import {
  NUMBER_257,
  NUMBER_262,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { NO_VALUE } from './absent.js';

export interface FileType {
  readonly description: string;
  readonly mime: string;
}

const MAGIC: readonly (readonly [readonly number[], FileType])[] = [
  [[
    hex.HEX_7F,
    hex.HEX_45,
    hex.HEX_4C,
    hex.HEX_46,
  ], { description: 'ELF executable', mime: 'application/x-elf' }],
  [[
    hex.HEX_89,
    hex.HEX_50,
    hex.HEX_4E,
    hex.HEX_47,
  ], { description: 'PNG image data', mime: 'image/png' }],
  [[
    hex.HEX_FF,
    hex.HEX_D8,
    hex.HEX_FF,
  ], { description: 'JPEG image data', mime: 'image/jpeg' }],
  [[
    hex.HEX_47,
    hex.HEX_49,
    hex.HEX_46,
    hex.HEX_38,
  ], { description: 'GIF image data', mime: 'image/gif' }],
  [[
    hex.HEX_25,
    hex.HEX_50,
    hex.HEX_44,
    hex.HEX_46,
    hex.HEX_2D,
  ], { description: 'PDF document', mime: 'application/pdf' }],
  [[hex.HEX_1F, hex.HEX_8B], { description: 'gzip compressed data', mime: 'application/gzip' }],
  [[
    hex.HEX_42,
    hex.HEX_5A,
    hex.HEX_68,
  ], { description: 'bzip2 compressed data', mime: 'application/x-bzip2' }],
  [[
    hex.HEX_FD,
    hex.HEX_37,
    hex.HEX_7A,
    hex.HEX_58,
    hex.HEX_5A,
    hex.HEX_00,
  ], { description: 'XZ compressed data', mime: 'application/x-xz' }],
  [[
    hex.HEX_28,
    hex.HEX_B5,
    hex.HEX_2F,
    hex.HEX_FD,
  ], { description: 'Zstandard compressed data', mime: 'application/zstd' }],
  [[
    hex.HEX_50,
    hex.HEX_4B,
    hex.HEX_03,
    hex.HEX_04,
  ], { description: 'Zip archive data', mime: 'application/zip' }],
  [
    [
      hex.HEX_37,
      hex.HEX_7A,
      hex.HEX_BC,
      hex.HEX_AF,
      hex.HEX_27,
      hex.HEX_1C,
    ],
    { description: '7-zip archive data', mime: 'application/x-7z-compressed' },
  ],
  [[
    hex.HEX_52,
    hex.HEX_61,
    hex.HEX_72,
    hex.HEX_21,
  ], { description: 'RAR archive data', mime: 'application/vnd.rar' }],
  [
    [
      hex.HEX_53,
      hex.HEX_51,
      hex.HEX_4C,
      hex.HEX_69,
      hex.HEX_74,
      hex.HEX_65,
      hex.HEX_20,
      hex.HEX_66,
      hex.HEX_6F,
      hex.HEX_72,
      hex.HEX_6D,
      hex.HEX_61,
      hex.HEX_74,
      hex.HEX_20,
      hex.HEX_33,
      hex.HEX_00,
    ],
    { description: 'SQLite 3 database', mime: 'application/vnd.sqlite3' },
  ],
  [[
    hex.HEX_00,
    hex.HEX_61,
    hex.HEX_73,
    hex.HEX_6D,
  ], { description: 'WebAssembly binary module', mime: 'application/wasm' }],
  [[
    hex.HEX_30,
    hex.HEX_37,
    hex.HEX_30,
    hex.HEX_37,
    hex.HEX_30,
    hex.HEX_31,
  ], { description: 'ASCII cpio archive', mime: 'application/x-cpio' }],
  [
    [
      hex.HEX_21,
      hex.HEX_3C,
      hex.HEX_61,
      hex.HEX_72,
      hex.HEX_63,
      hex.HEX_68,
      hex.HEX_3E,
      hex.HEX_0A,
    ],
    { description: 'current ar archive', mime: 'application/x-ar' },
  ],
  [[hex.HEX_4D, hex.HEX_5A], { description: 'PE executable', mime: 'application/vnd.microsoft.portable-executable' }],
];

/**
 * Matches the fixed magic-byte table.
 *
 * @param data - File prefix bytes.
 * @returns The matching file type, if any.
 */
export const matchMagic = (data: DeepReadonly<Buffer>): FileType | undefined => {
  for (const [bytes, type] of MAGIC) {
    if (data.length >= bytes.length && bytes.every((byte: number, index: number): boolean => data[index] === byte)) {
      return type;
    }
  }
  return NO_VALUE;
};

/**
 * Matches the POSIX tar header magic at offset 257.
 *
 * @param data - File prefix bytes.
 * @returns The tar file type, if matched.
 */
export const matchTar = (data: DeepReadonly<Buffer>): FileType | undefined => {
  if (data.length >= NUMBER_262 && data.subarray(NUMBER_257, NUMBER_262).toString('latin1') === 'ustar') {
    return { description: 'POSIX tar archive', mime: 'application/x-tar' };
  }
  return NO_VALUE;
};
