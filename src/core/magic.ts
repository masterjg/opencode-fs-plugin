import {
  type FileType,
  matchMagic,
  matchTar,
} from './magic-table.js';
import type { Buf } from './readonly.js';
import { HEX_80 } from './numbers-base.js';
import { ZERO } from './numbers.js';
export type { FileType };
const matchText = (data: Buf): FileType => {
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
export const detectFileType = (data: Buf): FileType => {
  if (data.length === ZERO) {
    return { description: 'empty', mime: 'inode/x-empty' };
  }
  const magic: FileType | undefined = matchMagic(data);
  if (typeof magic !== 'undefined') {
    return magic;
  }
  const tar: Exclude<Extract<FileType | undefined, unknown>, never> = matchTar(data);
  if (typeof tar !== 'undefined') {
    return tar;
  }
  return matchText(data);
};
