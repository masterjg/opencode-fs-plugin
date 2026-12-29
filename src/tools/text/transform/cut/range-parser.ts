import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Range as CutRange } from './range.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';

const MINIMUM_FIELD_POSITION = 1;
const RANGE_PATTERN = /^(?<start>\d+)(?:-(?<end>\d*))?$/u;

/** Parses comma-separated cut ranges and validates their bounds. */
export class RangeParser {
  private readonly pattern: RegExp = RANGE_PATTERN;

  private readonly regexGroups: Ro<NamedRegexGroups>;

  public constructor(regexGroups: Ro<NamedRegexGroups>) {
    this.regexGroups = regexGroups;
  }

  private static rangeEnd(start: number, endText: string | undefined): number {
    if (typeof endText === 'undefined') {
      return start;
    }
    if (endText === '') {
      return Number.POSITIVE_INFINITY;
    }
    return Number(endText);
  }

  public parse(value: string): CutRange[] {
    const ranges: CutRange[] = [];
    for (const part of value.split(',')) {
      if (part.length === CollectionSizes.empty) {
        continue;
      }
      ranges.push(this.parseRangePart(part, value));
    }
    if (ranges.length === CollectionSizes.empty) {
      throw new FsError(`Invalid field list: ${value}`, 'invalid');
    }
    return ranges;
  }

  private parseRangePart(part: string, value: string): CutRange {
    const match: RegExpExecArray | null = this.pattern.exec(part);
    if (match === null) {
      throw new FsError(`Invalid field list: ${value}`, 'invalid');
    }
    const groups: Record<string, string> = this.regexGroups.match(match);
    const start: number = Number(groups.start);
    const end: number = RangeParser.rangeEnd(start, groups.end);
    if (start < MINIMUM_FIELD_POSITION || end < start) {
      throw new FsError(`Invalid field range: ${part}`, 'invalid');
    }
    return { end, start };
  }
}
