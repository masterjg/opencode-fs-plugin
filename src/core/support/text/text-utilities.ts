import type { Ro } from '../readonly/ro.js';

/** Text code-point, escape, line, and byte-size utilities. */
export interface TextUtilities {
  readonly codePointLength: (text: string) => number;
  readonly codePoints: (text: string) => string[];
  readonly decodeCharEscape: (escaped: string) => string;
  readonly humanSize: (bytes: number) => string;
  readonly parseSize: (value: string) => number;
  readonly parseSizeMatch: (value: string, pattern: Ro<RegExp>) => Record<string, string>;
  readonly splitLines: (input: string) => string[];
}
