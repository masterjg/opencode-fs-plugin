import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';
import { NameClassifier as LsNameClassifier } from '@/tools/filesystem/inspect/ls/name-classifier.js';
import { OwnerFormatter as LsOwnerFormatter } from '@/tools/filesystem/inspect/ls/owner-formatter.js';
import { TimeFormatter as LsTimeFormatter } from '@/tools/filesystem/inspect/ls/time-formatter.js';
import type { ModeStatView } from '@/core/fs/paths/metadata/mode-stat-view.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { statViewSupport } from '@support/fs/stat-view-support.js';
import { UnicodeTextUtilities } from '@/core/support/unicode-text-utilities.js';

const MODE_FILE = 0o100644;
const MODE_EXEC = 0o100755;
const BLOCKS = 8;
const ISO_DATE = new Date('2024-01-05T09:07:00.123Z');
const OLD_LOCAL_DATE = new Date('2000-01-05T09:07:00');
const IDENTITY = {
  lookupGroup: async (): Promise<string> => await Promise.resolve('staff'),
  lookupUser: async (): Promise<string> => await Promise.resolve('alice'),
  resolveGid: async (): Promise<number> => await Promise.resolve(Digits.zero),
  resolveUid: async (): Promise<number> => await Promise.resolve(Digits.zero),
};

/** Builds a synthetic classification stat view. */
const classificationStats = function classificationStats(
  kind: string,
  mode: number,
): Ro<FileTypeStats & ModeStatView> {
  return {
    ...statViewSupport.statFor(kind),
    mode,
  };
};

it('classifies every ls entry type', (): void => {
  const classifier = new LsNameClassifier();
  expect(classifier.classify(
    'plain',
    classificationStats('file', MODE_FILE),
    false,
  )).toBe('plain');
  expect(classifier.classify(
    'dir',
    classificationStats('directory', MODE_FILE),
    true,
  )).toBe('dir/');
  expect(classifier.classify(
    'link',
    classificationStats('symlink', MODE_FILE),
    true,
  )).toBe('link@');
  expect(classifier.classify(
    'fifo',
    classificationStats('fifo', MODE_FILE),
    true,
  )).toBe('fifo|');
  expect(classifier.classify(
    'sock',
    classificationStats('socket', MODE_FILE),
    true,
  )).toBe('sock=');
});

it('classifies executable and unclassified entries', (): void => {
  const classifier = new LsNameClassifier();
  expect(classifier.classify(
    'run',
    classificationStats('file', MODE_EXEC),
    true,
  )).toBe('run*');
  expect(classifier.classify(
    'plain',
    classificationStats('file', MODE_FILE),
    true,
  )).toBe('plain');
});

it('formats every ls time style', (): void => {
  const formatter = new LsTimeFormatter();
  expect(formatter.format(ISO_DATE, { fullTime: true })).toBe('2024-01-05 09:07:00.123000000 +0000');
  expect(formatter.format(ISO_DATE, { timeStyle: 'full-iso' }))
    .toBe('2024-01-05 09:07:00.123000000 +0000');
  expect(formatter.format(ISO_DATE, { timeStyle: 'long-iso' })).toBe('2024-01-05 09:07');
  expect(formatter.format(ISO_DATE, { timeStyle: 'iso' })).toBe('01-05 09:07');
  expect(formatter.format(OLD_LOCAL_DATE, { timeStyle: 'locale' })).toBe('Jan  5  2000');
  expect(formatter.format(OLD_LOCAL_DATE, {})).toBe('Jan  5  2000');
});

it('formats owner columns and block sizes', async (): Promise<void> => {
  const numbers = new NumericStatConverter();
  const text = new UnicodeTextUtilities(new NamedRegexGroups());
  const owner = new LsOwnerFormatter(
    IDENTITY,
    numbers,
    text,
  );
  const stats = {
    blocks: BLOCKS,
    gid: Digits.zero,
    uid: Digits.zero,
  };
  expect(owner.blockSize(stats, {})).toBe('4');
  expect(owner.blockSize(stats, { human: true })).toBe('4.0K');
  expect(await owner.columns(stats, { numericIds: true })).toEqual(['0', '0']);
  expect(await owner.columns(stats, {})).toEqual(['alice', 'staff']);
  expect(await owner.columns(stats, { noOwner: true })).toEqual(['staff']);
  expect(await owner.columns(stats, { noGroup: true })).toEqual(['alice']);
  expect(await owner.columns(stats, { noGroup: true, noOwner: true })).toEqual([]);
});
