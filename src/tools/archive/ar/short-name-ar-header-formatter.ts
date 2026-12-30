import type { Member as ArchiveMember } from '@/core/archive/members/member.js';
import { ArHeaderLayout } from '@/tools/archive/ar/ar-header-layout.js';
import { NumberRadices } from '@/core/number-radices.js';
import type { Ro } from '@/core/readonly/ro.js';

const SPACE = ' ';

const HEADER_END = '`\n';

const SLASH = '/';

/**
 * Formats Unix ar headers with 16-byte GNU short names and padded fields.
 */
export class ShortNameArHeaderFormatter {
  private readonly headerEnd: string = HEADER_END;

  private readonly space: string = SPACE;

  /**
   * Formats the configured value.
   *
   * @param member The member input.
   * @returns The resulting value.
   */
  public format(member: Ro<ArchiveMember>): string {
    return [
      `${member.name}${SLASH}`.padEnd(ArHeaderLayout.nameWidth, this.space),
      String(member.mtime).padStart(ArHeaderLayout.timeWidth, this.space)
        .slice(-ArHeaderLayout.timeWidth),
      String(member.uid).padStart(ArHeaderLayout.idWidth, this.space)
        .slice(-ArHeaderLayout.idWidth),
      String(member.gid).padStart(ArHeaderLayout.idWidth, this.space)
        .slice(-ArHeaderLayout.idWidth),
      member.mode.toString(NumberRadices.octal).padStart(ArHeaderLayout.modeWidth, this.space)
        .slice(-ArHeaderLayout.modeWidth),
      String(member.data.length).padStart(ArHeaderLayout.sizeWidth, this.space)
        .slice(-ArHeaderLayout.sizeWidth),
      this.headerEnd,
    ].join('');
  }
}
