import { EIGHT } from '@/core/support/numbers/eight.js';
import { FIVE } from '@/core/support/numbers/five.js';
import { FOUR } from '@/core/support/numbers/four.js';
import type { MountInfo } from '@/tools/shared/mountinfo/mount-info.js';
import type { MountInfoParser } from '@/tools/shared/mountinfo/mount-info-parser.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { TWO } from '@/core/support/numbers/two.js';

const OCTAL_ESCAPE: RegExp = /\\(?<octal>[0-7]{3})/gu;

/** Parser for mountinfo rows with octal-escaped target and source paths. */
export class MountInfoLineParser implements MountInfoParser {
  private readonly eight: number = EIGHT;

  private readonly octalEscape: RegExp = OCTAL_ESCAPE;

  public parse(line: string): MountInfo {
    const fields: string[] = line.split(' ');
    const separator: number = fields.indexOf('-');
    return {
      fsType: String(fields[separator + ONE]),
      options: String(fields[FIVE]),
      source: this.decode(String(fields[separator + TWO])),
      target: this.decode(String(fields[FOUR])),
    };
  }

  private decode(value: string): string {
    return value.replaceAll(
      this.octalEscape,
      (...args: Ro<[string, string]>): string => String.fromCharCode(Number.parseInt(args[ONE], this.eight)),
    );
  }
}
