import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { NumberRadices } from '@/core/number-radices.js';
import type { Ro } from '@/core/readonly/ro.js';

const CAPTURE_GROUP_INDEX = 1;

const ESCAPED_OCTAL_PATTERN: RegExp = /\\(?<octal>[0-7]{3})/gu;

const FS_TYPE_FIELD_OFFSET = 1;

const OPTIONS_FIELD = 5;

const SOURCE_FIELD_OFFSET = 2;

const TARGET_FIELD = 4;

/**
 * Parser for mountinfo rows with octal-escaped target and source paths.
 */
export class LineParser {
  private readonly octalEscape: RegExp = ESCAPED_OCTAL_PATTERN;

  private readonly octalRadix: number = NumberRadices.octal;

  /**
   * Parses the configured value.
   *
   * @param line The line input.
   * @returns The resulting value.
   */
  public parse(line: string): MountInfo {
    const fields: string[] = line.split(' ');
    const separator: number = fields.indexOf('-');
    return {
      fsType: String(fields[separator + FS_TYPE_FIELD_OFFSET]),
      options: String(fields[OPTIONS_FIELD]),
      source: this.decode(String(fields[separator + SOURCE_FIELD_OFFSET])),
      target: this.decode(String(fields[TARGET_FIELD])),
    };
  }

  /**
   * Handles the decode operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private decode(value: string): string {
    return value.replaceAll(
      this.octalEscape,
      (...args: Ro<[string, string]>): string => String.fromCharCode(
        Number.parseInt(args[CAPTURE_GROUP_INDEX], this.octalRadix),
      ),
    );
  }
}
