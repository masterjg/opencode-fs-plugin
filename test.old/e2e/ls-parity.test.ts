import {
  describeSuites,
  lineIndex,
  type LsRow,
  omissionRows,
  suite,
} from './ls-parity-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { withProperty } from '../values.js';

const row = (id: string, spec: DeepReadonly<Omit<LsRow, 'id'>>): LsRow => ({ ...spec, id });

const orderCheck = (left: string, right: string): (stdout: string) => void => (stdout: string): void => {
  expect(lineIndex(stdout, left)).toBeLessThan(lineIndex(stdout, right));
};

const firstLineCheck = (expected: string): (stdout: string) => void => (stdout: string): void => {
  const [first] = stdout.split('\n');
  expect(first ?? '').toBe(expected);
};

const SUITES = [
  suite('supports block sizes, numeric ids, owner/group omission and quoting', [
    row('sized', { args: { size: true }, match: /^\d+ /mu }),
    row('numeric', { args: { numericIds: true }, match: /^[-dl].*\s\d+\s\d+\s/u }),
    row('long', { args: { long: true } }),
    ...omissionRows,
    row('longSized', { args: { ...{ human: true, long: true }, ...{ size: true } }, match: /\d+(?:\.\d+)?[KMG]? /u }),
    row('quoted', { args: { quote: true }, contains: '"a.log"' }),
  ]),
  suite('supports slash, version, extension and directory-first sorting', [
    row('slash', { args: { slash: true }, contains: 'dir/' }),
    row('version', { args: { versionSort: true }, check: orderCheck('v1.2', 'v1.10') }),
    row('extension', { args: { extensionSort: true }, check: orderCheck('z.md', 'b.txt') }),
    row('grouped', { args: { groupDirectoriesFirst: true }, check: firstLineCheck('dir') }),
  ], { ...withProperty('z.md', 'z') }),
  suite('supports timestamp styles and hide/ignore filters', [
    row('longIso', { args: { long: true, timeStyle: 'long-iso' }, match: /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/u }),
    row('full', {
      args: { fullTime: true, long: true },
      match: /\+0000 /u,
    }),
    row('fullIso', { args: { long: true, timeStyle: 'full-iso' }, match: /\+0000 /u }),
    row('iso', { args: { long: true, timeStyle: 'iso' }, match: /\d{2}-\d{2} \d{2}:\d{2}/u }),
    row('locale', { args: { long: true, timeStyle: 'locale' }, match: /[A-Z][a-z]{2} /u }),
    row('hidden', { args: { hide: ['*.log'] }, excludes: 'a.log' }),
    row('emptyPatterns', { args: { hide: [], ignore: [] }, contains: 'a.log' }),
    row('ignored', { args: { ignore: ['*.txt'] }, excludes: 'b.txt' }),
  ]),
];

describeSuites(SUITES);
