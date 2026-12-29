import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';
import { Values } from '@/core/support/numbers/values.js';

const text = new UnicodeTextUtilities(new NamedRegexGroups());

it('handles code points and escapes', (): void => {
  expect(text.codePoints('a😀')).toEqual(['a', '😀']);
  expect(text.codePointLength('a😀')).toBe(Digits.two);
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
    text.humanSize(Digits.zero),
    text.humanSize(Values.kibibyte),
    text.humanSize(Values.ten * Values.kibibyte),
    text.humanSize(-Values.kibibyte),
    text.humanSize(Values.kibibyte ** Digits.seven),
  ]).toEqual([
    String(Digits.zero),
    '1.0K',
    '10K',
    '-1.0K',
    '1024E',
  ]);
  expect(text.parseSize('10')).toBe(Values.ten);
  expect(text.parseSize('1K')).toBe(Values.kibibyte);
  const mebibyte: number = Values.kibibyte ** Digits.two;
  const gibibyte: number = Values.kibibyte ** Digits.three;
  expect(text.parseSize(' 1.5M ')).toBe(mebibyte * Digits.three / Digits.two);
  expect(text.parseSize('-2G')).toBe(-(Digits.two * gibibyte));
  expect(text.parseSize('5k')).toBe(Number('5') * Values.kibibyte);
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
