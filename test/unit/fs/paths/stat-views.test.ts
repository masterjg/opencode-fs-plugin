import { expect, it } from 'vitest';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrnoExistsErrorMatcher } from '@/core/fs/paths/errno-exists-error-matcher.js';
import { LexicalSubpathChecker } from '@/core/fs/paths/lexical-subpath-checker.js';
import { modeSupport } from '@support/fs/mode-support.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/node-stat-type-name-resolver.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { ONE } from '@/core/support/numbers/one.js';
import { RelativeDateFormatter } from '@/core/fs/paths/relative-date-formatter.js';
import { StatModeStringFormatter } from '@/core/fs/paths/stat-mode-string-formatter.js';
import { statViewSupport } from '@support/fs/stat-view-support.js';
import { TWO } from '@/core/support/numbers/two.js';

const typeNames = new NodeStatTypeNameResolver();
const numbers = new NumericStatConverter();
const relativeDates = new RelativeDateFormatter();
const existsMatcher = new ErrnoExistsErrorMatcher(new ErrnoErrorNormalizer());
const subpaths = new LexicalSubpathChecker();
const MODE_FILE = 0o100644;
const MODE_DIR = 0o40755;

it('resolves every entry type name and the unknown fallback', (): void => {
  expect(typeNames.resolve(statViewSupport.statFor('directory'))).toBe('directory');
  expect(typeNames.resolve(statViewSupport.statFor('symlink'))).toBe('symbolic link');
  expect(typeNames.resolve(statViewSupport.statFor('file'))).toBe('regular file');
  expect(typeNames.resolve(statViewSupport.statFor('fifo'))).toBe('fifo');
  expect(typeNames.resolve(statViewSupport.statFor('socket'))).toBe('socket');
  expect(typeNames.resolve(statViewSupport.statFor('character'))).toBe('character special file');
  expect(typeNames.resolve(statViewSupport.statFor('block'))).toBe('block special file');
  expect(typeNames.resolve(statViewSupport.statFor('other'))).toBe('unknown');
});

it('converts numbers and bigints to numbers', (): void => {
  expect(numbers.toNumber(ONE)).toBe(ONE);
  expect(numbers.toNumber(BigInt(TWO))).toBe(TWO);
});

it('formats recent and older dates', (): void => {
  const recent = new Date('2024-01-05T09:07:00');
  const now = new Date('2024-01-06T00:00:00');
  expect(relativeDates.format(recent, now)).toBe('Jan  5 09:07');
  expect(relativeDates.format(new Date('2000-01-01T00:00:00'), now)).toBe('Jan  1  2000');
  expect(relativeDates.format(new Date())).toMatch(/^[A-Z][a-z]{2} [ \d]\d \d{2}:\d{2}$/u);
});

it('formats stat modes through the mode codec', async (): Promise<void> => {
  await modeSupport.withModeCodec((codec): void => {
    const modeFormatter = new StatModeStringFormatter(codec, numbers);
    expect(modeFormatter.format({ mode: MODE_FILE })).toBe('-rw-r--r--');
    expect(modeFormatter.format({ mode: MODE_DIR })).toBe('drwxr-xr-x');
  });
});

it('matches existing-destination errors', (): void => {
  expect(existsMatcher.matches(Object.assign(new Error('exists'), { code: 'EEXIST' }))).toBe(true);
  expect(existsMatcher.matches(Object.assign(new Error('missing'), { code: 'ENOENT' })))
    .toBe(false);
  expect(existsMatcher.matches(new Error('plain'))).toBe(false);
});

it('checks lexical subpath containment', (): void => {
  expect(subpaths.contains('/tmp/root', '/tmp/root')).toBe(true);
  expect(subpaths.contains('/tmp/root', '/tmp/root/child')).toBe(true);
  expect(subpaths.contains('/tmp/root', '/tmp/other')).toBe(false);
  expect(subpaths.contains('/tmp/root', '/tmp/root/../child')).toBe(false);
});
