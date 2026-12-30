import type { Buf } from '@/core/readonly/buf.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { FileType } from '@/core/fs/file-type.js';
import { NO_VALUE } from '@/core/no-value.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';

interface MagicSignature {
  readonly signature: Buffer;
  readonly type: FileType;
}

const ASCII_LIMIT: number = 128;

const NUL_BYTE: number = 0;

const TAR_MAGIC_LENGTH: number = 5;

const TAR_MAGIC_OFFSET: number = 257;

const TAR_MAGIC_END: number = TAR_MAGIC_OFFSET + TAR_MAGIC_LENGTH;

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

/**
 * Parses the magic line.
 *
 * @param row The row input.
 * @returns The resulting value.
 */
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

/**
 * Magic-byte file type detector for common archives, executables, and text.
 */
export class MagicFileTypeDetector {
  private readonly asciiLimit: number = ASCII_LIMIT;

  private readonly magic: readonly MagicSignature[] = MAGIC_SIGNATURES;

  private readonly tarEnd: number = TAR_MAGIC_END;

  private readonly tarOffset: number = TAR_MAGIC_OFFSET;

  /**
   * Handles the detect operation.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  public detect(data: Buf): FileType {
    if (data.length === CollectionSizes.empty) {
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

  /**
   * Matches the magic.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  private matchMagic(data: Buf): FileType | undefined {
    for (const entry of this.magic) {
      if (data.length >= entry.signature.length
        && data.subarray(SequenceIndexes.first, entry.signature.length).equals(entry.signature)) {
        return entry.type;
      }
    }
    return NO_VALUE;
  }

  /**
   * Matches the tar.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  private matchTar(data: Buf): FileType | undefined {
    if (data.length >= this.tarEnd
      && data.subarray(this.tarOffset, this.tarEnd).toString('latin1') === 'ustar') {
      return TAR_TYPE;
    }
    return NO_VALUE;
  }

  /**
   * Matches the text.
   *
   * @param data The data input.
   * @returns The resulting value.
   */
  private matchText(data: Buf): FileType {
    if (data.includes(NUL_BYTE) || data.toString('utf8').includes('\uFFFD')) {
      return DATA_TYPE;
    }
    const ascii: boolean = data.every((byte: number): boolean => byte < this.asciiLimit);
    return ascii ? ASCII_TYPE : UTF8_TYPE;
  }
}
