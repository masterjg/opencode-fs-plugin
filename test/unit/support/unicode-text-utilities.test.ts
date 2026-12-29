import { expect, it } from 'vitest';
import { FsError } from '@/core/support/errors/fs-error.js';
import { KIBIBYTE } from '@/core/support/numbers/values/kibibyte.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { SEVEN } from '@/core/support/numbers/digits/seven.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const text = new UnicodeTextUtilities(new NamedRegexGroups());

it('handles code points and escapes', (): void => {
  expect(text.codePoints('a😀')).toEqual(['a', '😀']);
  expect(text.codePointLength('a😀')).toBe(TWO);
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
    text.humanSize(ZERO),
    text.humanSize(KIBIBYTE),
    text.humanSize(TEN * KIBIBYTE),
    text.humanSize(-KIBIBYTE),
    text.humanSize(KIBIBYTE ** SEVEN),
  ]).toEqual([
    String(ZERO),
    '1.0K',
    '10K',
    '-1.0K',
    '1024E',
  ]);
  expect(text.parseSize('10')).toBe(TEN);
  expect(text.parseSize('1K')).toBe(KIBIBYTE);
  const mebibyte: number = KIBIBYTE ** TWO;
  const gibibyte: number = KIBIBYTE ** THREE;
  expect(text.parseSize(' 1.5M ')).toBe(mebibyte * THREE / TWO);
  expect(text.parseSize('-2G')).toBe(-(TWO * gibibyte));
  expect(text.parseSize('5k')).toBe(Number('5') * KIBIBYTE);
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
