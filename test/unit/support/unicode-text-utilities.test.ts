import { expect, it } from 'vitest';
import { ByteUnits } from '@/core/support/byte-units.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';

const text = new UnicodeTextUtilities(new NamedRegexGroups());
const CODE_POINT_COUNT = 2;
const EMPTY_SIZE_BYTES = 0;
const FIVE_KIBIBYTE_COUNT = 5;
const NEGATIVE_TWO_GIBIBYTE_COUNT = 2;
const ONE_AND_A_HALF_MEBIBYTE_COUNT = 1.5;
const TEN_BYTES = 10;
const TEN_KIBIBYTE_COUNT = 10;
const ZEBIBYTE_SCALE_EXPONENT = 7;
const FIVE_KIBIBYTES = ByteUnits.bytesPerKibibyte * FIVE_KIBIBYTE_COUNT;
const NEGATIVE_TWO_GIBIBYTES = -ByteUnits.bytesPerGibibyte * NEGATIVE_TWO_GIBIBYTE_COUNT;
const ONE_AND_A_HALF_MEBIBYTES = ByteUnits.bytesPerMebibyte * ONE_AND_A_HALF_MEBIBYTE_COUNT;
const TEN_KIBIBYTES = ByteUnits.bytesPerKibibyte * TEN_KIBIBYTE_COUNT;

it('handles code points and escapes', (): void => {
  expect(text.codePoints('a😀')).toEqual(['a', '😀']);
  expect(text.codePointLength('a😀')).toBe(CODE_POINT_COUNT);
  expect([
    text.decodeCharEscape('n'),
    text.decodeCharEscape('t'),
    text.decodeCharEscape('\\'),
    text.decodeCharEscape('x'),
  ]).toEqual([
    '\n',
    '\t',
    '\\',
    '\\x',
  ]);
});

it('formats and parses byte sizes', (): void => {
  expect([
    text.humanSize(EMPTY_SIZE_BYTES),
    text.humanSize(ByteUnits.bytesPerKibibyte),
    text.humanSize(TEN_KIBIBYTES),
    text.humanSize(-ByteUnits.bytesPerKibibyte),
    text.humanSize(ByteUnits.bytesPerKibibyte ** ZEBIBYTE_SCALE_EXPONENT),
  ]).toEqual([
    String(EMPTY_SIZE_BYTES),
    '1.0K',
    '10K',
    '-1.0K',
    '1024E',
  ]);
  expect(text.parseSize('10')).toBe(TEN_BYTES);
  expect(text.parseSize('1K')).toBe(ByteUnits.bytesPerKibibyte);
  expect(text.parseSize(' 1.5M ')).toBe(ONE_AND_A_HALF_MEBIBYTES);
  expect(text.parseSize('-2G')).toBe(NEGATIVE_TWO_GIBIBYTES);
  expect(text.parseSize('5k')).toBe(FIVE_KIBIBYTES);
  expect((): number => text.parseSize('')).toThrow(FsError);
  expect((): number => text.parseSize('nope')).toThrow(/Invalid size/u);
});

it('matches size patterns and splits lines', (): void => {
  expect(text.parseSizeMatch('ab', /(?<left>a)(?<right>b)/u)).toEqual({ left: 'a', right: 'b' });
  expect((): Record<string, string> => text.parseSizeMatch('x', /y/u)).toThrow(FsError);
  expect(text.splitLines('')).toEqual([]);
  expect(text.splitLines('a\nb\n')).toEqual(['a', 'b']);
  expect(text.splitLines('a\nb')).toEqual(['a', 'b']);
  expect(text.splitLines('\n')).toEqual(['']);
});
