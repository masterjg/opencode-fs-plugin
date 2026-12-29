import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { Digits } from '@/core/support/numbers/digits.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { Values } from '@/core/support/numbers/values.js';

const SPACE = ' ';
const HEADER_END = '`\n';
const SLASH = '/';

/** Formats Unix ar headers with 16-byte GNU short names and padded fields. */
export class ShortNameArHeaderFormatter {
  private readonly headerEnd: string = HEADER_END;

  private readonly idWidth: number = Digits.six;

  private readonly modeWidth: number = Digits.eight;

  private readonly nameWidth: number = Values.sixteen;

  private readonly radix: number = Digits.eight;

  private readonly sizeWidth: number = Values.ten;

  private readonly space: string = SPACE;

  private readonly timeWidth: number = Values.twelve;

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
