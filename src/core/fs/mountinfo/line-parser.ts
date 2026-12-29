import { Digits } from '@/core/support/numbers/digits.js';
import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const OCTAL_ESCAPE: RegExp = /\\(?<octal>[0-7]{3})/gu;

/** Parser for mountinfo rows with octal-escaped target and source paths. */
export class LineParser {
  private readonly eight: number = Digits.eight;

  private readonly octalEscape: RegExp = OCTAL_ESCAPE;

  public parse(line: string): MountInfo {
    const fields: string[] = line.split(' ');
    const separator: number = fields.indexOf('-');
    return {
      fsType: String(fields[separator + Digits.one]),
      options: String(fields[Digits.five]),
      source: this.decode(String(fields[separator + Digits.two])),
      target: this.decode(String(fields[Digits.four])),
    };
  }

  private decode(value: string): string {
    return value.replaceAll(
      this.octalEscape,
      (...args: Ro<[string, string]>): string => String.fromCharCode(Number.parseInt(args[Digits.one], this.eight)),
    );
  }
}
