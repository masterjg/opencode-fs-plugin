import {
  NUMBER_257,
  NUMBER_262,
  ONE,
  TWO,
  ZERO,
} from './numbers.js';
import { arrayValue } from './collection.js';
import type { Buf } from './readonly.js';
import { NO_VALUE } from './absent.js';

export interface FileType {
  readonly description: string;
  readonly mime: string;
}
const MAGIC_TEXT = `
7f454c46|ELF executable|application/x-elf
89504e47|PNG image data|image/png
ffd8ff|JPEG image data|image/jpeg
47494638|GIF image data|image/gif
255044462d|PDF document|application/pdf
1f8b|gzip compressed data|application/gzip
425a68|bzip2 compressed data|application/x-bzip2
fd377a585a00|XZ compressed data|application/x-xz
28b52ffd|Zstandard compressed data|application/zstd
504b0304|Zip archive data|application/zip
377abcaf271c|7-zip archive data|application/x-7z-compressed
52617221|RAR archive data|application/vnd.rar
53514c69746520666f726d6174203300|SQLite 3 database|application/vnd.sqlite3
0061736d|WebAssembly binary module|application/wasm
303730373031|ASCII cpio archive|application/x-cpio
213c617263683e0a|current ar archive|application/x-ar
4d5a|PE executable|application/vnd.microsoft.portable-executable
`;
const column = (columns: readonly string[], index: number): string => arrayValue(
  columns,
  index,
  'magic field',
);
const magicRow = function magicRow(row: string): readonly [Buf, FileType] {
  const columns: string[] = row.split('|');
  const signature: string = column(columns, ZERO);
  const description: string = column(columns, ONE);
  const mime: string = column(columns, TWO);
  return [Buffer.from(signature, 'hex'), { description, mime }];
};
const MAGIC: readonly (readonly [Buf, FileType])[] = MAGIC_TEXT.trim()
  .split('\n')
  .map(magicRow);
export const matchMagic = (data: Buf): FileType | undefined => {
  for (const [signature, type] of MAGIC) {
    if (data.length >= signature.length && data.subarray(ZERO, signature.length).equals(signature)) {
      return type;
    }
  }
  return NO_VALUE;
};
export const matchTar = (data: Buf): FileType | undefined => {
  if (data.length >= NUMBER_262 && data.subarray(NUMBER_257, NUMBER_262).toString('latin1') === 'ustar') {
    return { description: 'POSIX tar archive', mime: 'application/x-tar' };
  }
  return NO_VALUE;
};
