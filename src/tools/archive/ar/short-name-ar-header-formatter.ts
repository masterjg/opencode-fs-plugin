import type { Member as ArchiveMember } from '@/core/archive/members/member.js';

import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIX } from '@/core/support/numbers/digits/six.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { TWELVE } from '@/core/support/numbers/values/twelve.js';

const SPACE = ' ';
const HEADER_END = '`\n';
const SLASH = '/';

/** Formats Unix ar headers with 16-byte GNU short names and padded fields. */
export class ShortNameArHeaderFormatter {
  private readonly headerEnd: string = HEADER_END;

  private readonly idWidth: number = SIX;

  private readonly modeWidth: number = EIGHT;

  private readonly nameWidth: number = SIXTEEN;

  private readonly radix: number = EIGHT;

  private readonly sizeWidth: number = TEN;

  private readonly space: string = SPACE;

  private readonly timeWidth: number = TWELVE;

  public format(member: Ro<ArchiveMember>): string {
    return [
      `${member.name}${SLASH}`.padEnd(this.nameWidth, this.space),
      String(member.mtime).padStart(this.timeWidth, this.space)
        .slice(-this.timeWidth),
      String(member.uid).padStart(this.idWidth, this.space)
        .slice(-this.idWidth),
      String(member.gid).padStart(this.idWidth, this.space)
        .slice(-this.idWidth),
      member.mode.toString(this.radix).padStart(this.modeWidth, this.space)
        .slice(-this.modeWidth),
      String(member.data.length).padStart(this.sizeWidth, this.space)
        .slice(-this.sizeWidth),
      this.headerEnd,
    ].join('');
  }
}
