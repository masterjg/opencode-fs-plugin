import {
  HEX_00,
  HEX_03,
  HEX_04,
  HEX_0A,
  HEX_1C,
  HEX_1F,
  HEX_20,
  HEX_21,
  HEX_25,
  HEX_27,
  HEX_28,
  HEX_2D,
  HEX_2F,
  HEX_30,
  HEX_31,
  HEX_33,
  HEX_37,
  HEX_38,
  HEX_3C,
  HEX_3E,
  HEX_42,
  HEX_44,
  HEX_45,
  HEX_46,
  HEX_47,
  HEX_49,
  HEX_4B,
  HEX_4C,
  HEX_4D,
  HEX_4E,
  HEX_50,
  HEX_51,
  HEX_52,
  HEX_53,
  HEX_58,
  HEX_5A,
  HEX_61,
  HEX_63,
  HEX_65,
  HEX_66,
  HEX_68,
  HEX_69,
  HEX_6D,
  HEX_6F,
  HEX_72,
  HEX_73,
  HEX_74,
  HEX_7A,
  HEX_7F,
  HEX_80,
  HEX_89,
  HEX_8B,
  HEX_AF,
  HEX_B5,
  HEX_BC,
  HEX_D8,
  HEX_FD,
  HEX_FF,
} from './numbers-base.js';
import {
  NUMBER_257,
  NUMBER_262,
  ZERO,
} from './numbers.js';
import type { DeepReadonly } from './readonly.js';
import { NO_VALUE } from './absent.js';
export interface FileType {
  readonly description: string;
  readonly mime: string;
}

const MAGIC: readonly (readonly [readonly number[], FileType])[] = [
  [[
    HEX_7F,
    HEX_45,
    HEX_4C,
    HEX_46,
  ], { description: 'ELF executable', mime: 'application/x-elf' }],
  [[
    HEX_89,
    HEX_50,
    HEX_4E,
    HEX_47,
  ], { description: 'PNG image data', mime: 'image/png' }],
  [[
    HEX_FF,
    HEX_D8,
    HEX_FF,
  ], { description: 'JPEG image data', mime: 'image/jpeg' }],
  [[
    HEX_47,
    HEX_49,
    HEX_46,
    HEX_38,
  ], { description: 'GIF image data', mime: 'image/gif' }],
  [[
    HEX_25,
    HEX_50,
    HEX_44,
    HEX_46,
    HEX_2D,
  ], { description: 'PDF document', mime: 'application/pdf' }],
  [[HEX_1F, HEX_8B], { description: 'gzip compressed data', mime: 'application/gzip' }],
  [[
    HEX_42,
    HEX_5A,
    HEX_68,
  ], { description: 'bzip2 compressed data', mime: 'application/x-bzip2' }],
  [[
    HEX_FD,
    HEX_37,
    HEX_7A,
    HEX_58,
    HEX_5A,
    HEX_00,
  ], { description: 'XZ compressed data', mime: 'application/x-xz' }],
  [[
    HEX_28,
    HEX_B5,
    HEX_2F,
    HEX_FD,
  ], { description: 'Zstandard compressed data', mime: 'application/zstd' }],
  [[
    HEX_50,
    HEX_4B,
    HEX_03,
    HEX_04,
  ], { description: 'Zip archive data', mime: 'application/zip' }],
  [
    [
      HEX_37,
      HEX_7A,
      HEX_BC,
      HEX_AF,
      HEX_27,
      HEX_1C,
    ],
    { description: '7-zip archive data', mime: 'application/x-7z-compressed' },
  ],
  [[
    HEX_52,
    HEX_61,
    HEX_72,
    HEX_21,
  ], { description: 'RAR archive data', mime: 'application/vnd.rar' }],
  [
    [
      HEX_53,
      HEX_51,
      HEX_4C,
      HEX_69,
      HEX_74,
      HEX_65,
      HEX_20,
      HEX_66,
      HEX_6F,
      HEX_72,
      HEX_6D,
      HEX_61,
      HEX_74,
      HEX_20,
      HEX_33,
      HEX_00,
    ],
    { description: 'SQLite 3 database', mime: 'application/vnd.sqlite3' },
  ],
  [[
    HEX_00,
    HEX_61,
    HEX_73,
    HEX_6D,
  ], { description: 'WebAssembly binary module', mime: 'application/wasm' }],
  [[
    HEX_30,
    HEX_37,
    HEX_30,
    HEX_37,
    HEX_30,
    HEX_31,
  ], { description: 'ASCII cpio archive', mime: 'application/x-cpio' }],
  [
    [
      HEX_21,
      HEX_3C,
      HEX_61,
      HEX_72,
      HEX_63,
      HEX_68,
      HEX_3E,
      HEX_0A,
    ],
    { description: 'current ar archive', mime: 'application/x-ar' },
  ],
  [[HEX_4D, HEX_5A], { description: 'PE executable', mime: 'application/vnd.microsoft.portable-executable' }],
];

/**
 * Matches the fixed magic-byte table.
 *
 * @param data -
 * @returns
 */
const matchMagic = (data: DeepReadonly<Buffer>): FileType | undefined => {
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
 * @param data -
 * @returns
 */
const matchTar = (data: DeepReadonly<Buffer>): FileType | undefined => {
  if (data.length >= NUMBER_262 && data.subarray(NUMBER_257, NUMBER_262).toString('latin1') === 'ustar') {
    return { description: 'POSIX tar archive', mime: 'application/x-tar' };
  }
  return NO_VALUE;
};

/**
 * Classifies NUL-free, valid UTF-8 content as ASCII or UTF-8 text.
 *
 * @param data -
 * @returns
 */
const matchText = (data: DeepReadonly<Buffer>): FileType => {
  if (data.includes(ZERO)) {
    return { description: 'data', mime: 'application/octet-stream' };
  }
  const text: string = data.toString('utf8');
  if (text.includes('\uFFFD')) {
    return { description: 'data', mime: 'application/octet-stream' };
  }
  const ascii: boolean = data.every((byte: number): boolean => byte < HEX_80);
  return ascii
    ? { description: 'ASCII text', mime: 'text/plain' }
    : { description: 'UTF-8 Unicode text', mime: 'text/plain; charset=utf-8' };
};

/**
 * Detects a file type from magic bytes.
 *
 * @param data -
 * @returns
 */
export const detectFileType = (data: DeepReadonly<Buffer>): FileType => {
  if (data.length === ZERO) {
    return { description: 'empty', mime: 'inode/x-empty' };
  }
  const magic: FileType | undefined = matchMagic(data);
  if (typeof magic !== 'undefined') {
    return magic;
  }
  const tar: FileType | undefined = matchTar(data);
  if (typeof tar !== 'undefined') {
    return tar;
  }
  return matchText(data);
};
