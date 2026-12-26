import type { Buf } from '../support/readonly/buf.js';
import type { FileType } from './file-type.js';
import type { FileTypeDetector } from './file-type-detector.js';
import { FIVE } from '../support/numbers/five.js';
import { FOUR } from '../support/numbers/four.js';
import { KIBIBYTE } from '../support/numbers/kibibyte.js';
import { NO_VALUE } from '../support/absent/no-value.js';
import { ONE } from '../support/numbers/one.js';
import { SEVEN } from '../support/numbers/seven.js';
import { TWO } from '../support/numbers/two.js';
import { ZERO } from '../support/numbers/zero.js';

interface MagicSignature {
  readonly signature: Buffer;
  readonly type: FileType;
}

const ASCII_LIMIT: number = TWO ** SEVEN;
const QUARTER_KIBIBYTE: number = KIBIBYTE / FOUR;
const TAR_OFFSET: number = QUARTER_KIBIBYTE + ONE;
const TAR_END: number = TAR_OFFSET + FIVE;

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

const parseMagicLine = function parseMagicLine(row: string): MagicSignature {
  const [
    signature = '',
    description = '',
    mime = '',
  ] = row.split('|');
  return {
    signature: Buffer.from(signature, 'hex'),
    type: { description, mime },
  };
};

const MAGIC_SIGNATURES: readonly MagicSignature[] = MAGIC_TEXT.trim()
  .split('\n')
  .map(parseMagicLine);

const EMPTY_TYPE: FileType = { description: 'empty', mime: 'inode/x-empty' };
const DATA_TYPE: FileType = { description: 'data', mime: 'application/octet-stream' };
const ASCII_TYPE: FileType = { description: 'ASCII text', mime: 'text/plain' };
const UTF8_TYPE: FileType = { description: 'UTF-8 Unicode text', mime: 'text/plain; charset=utf-8' };
const TAR_TYPE: FileType = { description: 'POSIX tar archive', mime: 'application/x-tar' };

/** Magic-byte file type detector for common archives, executables, and text. */
export class DefaultFileTypeDetector implements FileTypeDetector {
  private readonly asciiLimit: number = ASCII_LIMIT;

  private readonly magic: readonly MagicSignature[] = MAGIC_SIGNATURES;

  private readonly tarEnd: number = TAR_END;

  private readonly tarOffset: number = TAR_OFFSET;

  public detect(data: Buf): FileType {
    if (data.length === ZERO) {
      return EMPTY_TYPE;
    }
    const magic: FileType | undefined = this.matchMagic(data);
    if (typeof magic !== 'undefined') {
      return magic;
    }
    const tar: FileType | undefined = this.matchTar(data);
    if (typeof tar !== 'undefined') {
      return tar;
    }
    return this.matchText(data);
  }

  private matchMagic(data: Buf): FileType | undefined {
    for (const entry of this.magic) {
      if (data.length >= entry.signature.length
        && data.subarray(ZERO, entry.signature.length).equals(entry.signature)) {
        return entry.type;
      }
    }
    return NO_VALUE;
  }

  private matchTar(data: Buf): FileType | undefined {
    if (data.length >= this.tarEnd
      && data.subarray(this.tarOffset, this.tarEnd).toString('latin1') === 'ustar') {
      return TAR_TYPE;
    }
    return NO_VALUE;
  }

  private matchText(data: Buf): FileType {
    if (data.includes(ZERO) || data.toString('utf8').includes('\uFFFD')) {
      return DATA_TYPE;
    }
    const ascii: boolean = data.every((byte: number): boolean => byte < this.asciiLimit);
    return ascii ? ASCII_TYPE : UTF8_TYPE;
  }
}
