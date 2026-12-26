import { expect, it } from 'vitest';
import { codePointLength } from '@/core/support/text/code-point-length.js';
import { codePoints } from '@/core/support/text/code-points.js';
import { decodeCharEscape } from '@/core/support/text/decode-char-escape.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { humanSize } from '@/core/support/text/human-size.js';
import { KIBIBYTE } from '@/core/support/numbers/kibibyte.js';
import { parseSize } from '@/core/support/text/parse-size.js';
import { parseSizeMatch } from '@/core/support/text/parse-size-match.js';
import { SEVEN } from '@/core/support/numbers/seven.js';
import { splitLines } from '@/core/support/text/split-lines.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('handles code points and escapes', (): void => {
  expect(codePoints('a😀')).toEqual(['a', '😀']);
  expect(codePointLength('a😀')).toBe(TWO);
  expect([
    decodeCharEscape('n'),
    decodeCharEscape('t'),
    decodeCharEscape('\\'),
    decodeCharEscape('x'),
  ]).toEqual([
    '\n',
    '\t',
    '\\',
    '\\x',
  ]);
});

it('formats and parses byte sizes', (): void => {
  expect([
    humanSize(ZERO),
    humanSize(KIBIBYTE),
    humanSize(TEN * KIBIBYTE),
    humanSize(-KIBIBYTE),
    humanSize(KIBIBYTE ** SEVEN),
  ]).toEqual([
    String(ZERO),
    '1.0K',
    '10K',
    '-1.0K',
    '1024E',
  ]);
  expect(parseSize('10')).toBe(TEN);
  expect(parseSize('1K')).toBe(KIBIBYTE);
  const mebibyte: number = KIBIBYTE ** TWO;
  const gibibyte: number = KIBIBYTE ** THREE;
  expect(parseSize(' 1.5M ')).toBe(mebibyte * THREE / TWO);
  expect(parseSize('-2G')).toBe(-(TWO * gibibyte));
  expect(parseSize('5k')).toBe(Number('5') * KIBIBYTE);
  expect((): number => parseSize('')).toThrow(FsError);
  expect((): number => parseSize('nope')).toThrow(/Invalid size/u);
});

it('matches size patterns and splits lines', (): void => {
  expect(parseSizeMatch('ab', /(?<left>a)(?<right>b)/u)).toEqual({ left: 'a', right: 'b' });
  expect((): Record<string, string> => parseSizeMatch('x', /y/u)).toThrow(FsError);
  expect(splitLines('')).toEqual([]);
  expect(splitLines('a\nb\n')).toEqual(['a', 'b']);
  expect(splitLines('a\nb')).toEqual(['a', 'b']);
  expect(splitLines('\n')).toEqual(['']);
});
