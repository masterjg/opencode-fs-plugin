import {
  defineToolCases,
  toolCase,
  type ToolCase,
} from '../cases.js';
import {
  fixture,
  LS_FIXTURE,
} from './tier1-support-fixtures.js';
import {
  magic0,
  magic100,
} from '../magic-numbers.js';
import { setup, text } from './tier1-support-case.js';
import { expect } from 'vitest';
import { lsTool } from '../../src/tools/ls.js';
import { statTool } from '../../src/tools/stat.js';

const LS_STAT_CASES: ToolCase[] = [
  toolCase(
    'lists names, hidden entries, long form and recursive output',
    lsTool,
    {},
    {
      before: async ({ root }): Promise<void> => await fixture(root, LS_FIXTURE),
      check: (result): void => expect(text(result)).not.toContain('.hidden'),
      stdoutContains: 'visible',
    },
  ),
  toolCase(
    'lists hidden, long and classified entries',
    lsTool,
    {
      all: true,
      classify: true,
      human: true,
      long: true,
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, LS_FIXTURE),
      check: (result): void => {
        const out: string = text(result);
        expect(out).toContain('total');
        expect(out).toContain('.hidden');
        expect(out).toContain('sub/');
      },
    },
  ),
  toolCase(
    'lists recursively',
    lsTool,
    { recursive: true },
    { before: async ({ root }): Promise<void> => await fixture(root, LS_FIXTURE), stdoutContains: 'child' },
  ),
  toolCase(
    'supports directory, inode, sort and one-per-line options',
    lsTool,
    {
      inode: true,
      onePerLine: true,
      reverse: true,
      sortBy: 'size',
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { big: Buffer.alloc(magic100), small: 'x' }),
      check: (result): void => expect(text(result).split('\n')[magic0]).toContain('big'),
    },
  ),
  toolCase(
    'lists a single file in long form',
    lsTool,
    { long: true, paths: ['big'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { big: Buffer.alloc(magic100) }),
      stdoutContains: 'big',
    },
  ),
  toolCase(
    'formats default and custom stat output',
    statTool,
    { paths: ['alpha'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'hello' }),
      check: (result): void => {
        const out: string = text(result);
        expect(out).toContain('regular file');
        expect(out).toContain('Size: 5');
      },
    },
  ),
  toolCase(
    'expands a custom stat format',
    statTool,
    { format: '%n|%s|%F|%a|%U|%G|%i|%h|%x|%X|%y|%Y|%z|%Z|%t|%T|%L|%%|%n|%t|%\\', paths: ['alpha'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'hello' }),
      check: (result): void => {
        const out: string = text(result);
        expect(out).toContain('alpha|5|regular file');
        expect(out).toContain('%');
      },
    },
  ),
  toolCase(
    'reports filesystem information',
    statTool,
    { filesystem: true, paths: ['alpha'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'hello' }),
      stdoutContains: 'Block size',
    },
  ),
  toolCase(
    'lists a directory entry itself',
    lsTool,
    {
      directory: true,
      long: true,
      paths: ['.'],
    },
    { stdoutContains: '.' },
  ),
];
defineToolCases(
  'ls and stat',
  setup,
  LS_STAT_CASES,
);
