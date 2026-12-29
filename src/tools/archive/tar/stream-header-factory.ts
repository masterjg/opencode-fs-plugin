import type * as tar from 'tar-stream';
import { Digits } from '@/core/support/numbers/digits.js';
import { SlashPathSeparatorNormalizer } from '@/core/archive/members/slash-path-separator-normalizer.js';

const OCTAL_644 = 0o644;

/** Creates default tar headers for inline or stdin-created archive entries. */
export class StreamHeaderFactory {
  private readonly defaultMode: number = OCTAL_644;

  private readonly namer: SlashPathSeparatorNormalizer = new SlashPathSeparatorNormalizer();

  private readonly zero: number = Digits.zero;

  public create(name: string, size: number): tar.Header {
    return {
      devmajor: this.zero,
      devminor: this.zero,
      gid: this.zero,
      gname: '',
      linkname: '',
      mode: this.defaultMode,
      mtime: new Date(),
      name: this.namer.name(name),
      size,
      type: 'file',
      uid: this.zero,
      uname: '',
    };
  }
}
