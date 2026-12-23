import {
  describeSuites,
  lineIndex,
  type LsSuite,
  omissionRows,
  suite,
} from './ls-parity-support.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';
import { namedKey172 } from '../named-keys.js';

const SUITES: readonly LsSuite[] = [
  suite('supports block sizes, numeric ids, owner/group omission and quoting', [
    {
      flags: { size: true },
      id: 'sized',
      match: /^\d+ /mu,
    },
    {
      flags: { numericIds: true },
      id: 'numeric',
      match: /^[-dl].*\s\d+\s\d+\s/u,
    },
    { flags: { long: true }, id: 'long' },
    ...omissionRows,
    {
      flags: {
        human: true,
        long: true,
        size: true,
      },
      id: 'longSized',
      match: /\d+(?:\.\d+)?[KMG]? /u,
    },
    {
      contains: '"a.log"',
      flags: { quote: true },
      id: 'quoted',
    },
  ]),
  suite(
    'supports slash, version, extension and directory-first sorting',
    [
      {
        contains: 'dir/',
        flags: { slash: true },
        id: 'slash',
      },
      {
        check: (stdout: string): void => {
          expect(lineIndex(stdout, 'v1.2')).toBeLessThan(lineIndex(stdout, 'v1.10'));
        },
        flags: { versionSort: true },
        id: 'version',
      },
      {
        check: (stdout: string): void => {
          expect(lineIndex(stdout, 'z.md')).toBeLessThan(lineIndex(stdout, 'b.txt'));
        },
        flags: { extensionSort: true },
        id: 'extension',
      },
      {
        check: (stdout: string): void => {
          expect(stdout.split('\n')[magic0]).toBe('dir');
        },
        flags: { groupDirectoriesFirst: true },
        id: 'grouped',
      },
    ],
    { [namedKey172]: 'z' },
  ),
  suite('supports timestamp styles and hide/ignore filters', [
    {
      flags: { long: true, timeStyle: 'long-iso' },
      id: 'longIso',
      match: /\d{4}-\d{2}-\d{2} \d{2}:\d{2}/u,
    },
    {
      flags: { fullTime: true, long: true },
      id: 'full',
      match: /\+0000 /u,
    },
    {
      flags: { long: true, timeStyle: 'full-iso' },
      id: 'fullIso',
      match: /\+0000 /u,
    },
    {
      flags: { long: true, timeStyle: 'iso' },
      id: 'iso',
      match: /\d{2}-\d{2} \d{2}:\d{2}/u,
    },
    {
      flags: { long: true, timeStyle: 'locale' },
      id: 'locale',
      match: /[A-Z][a-z]{2} /u,
    },
    {
      excludes: 'a.log',
      flags: { hide: ['*.log'] },
      id: 'hidden',
    },
    {
      contains: 'a.log',
      flags: { hide: [], ignore: [] },
      id: 'emptyPatterns',
    },
    {
      excludes: 'b.txt',
      flags: { ignore: ['*.txt'] },
      id: 'ignored',
    },
  ]),
];

describeSuites(SUITES);
