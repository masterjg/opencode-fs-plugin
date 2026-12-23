import {
  type CaseContext,
  toolCase,
} from '../cases.js';
import {
  describe,
  expect,
} from 'vitest';
import {
  fixture,
  register,
  setup,
  type Table,
} from './options-support.js';
import {
  magic1,
  magic10,
  magic2,
} from '../magic-numbers.js';
import { catTool } from '../../src/tools/cat.js';
import { headTool } from '../../src/tools/head.js';
import { tailTool } from '../../src/tools/tail.js';

const TABLES: readonly Table[] = [
  [
    'cat handles tabs, non-printing bytes and missing input',
    setup,
    [
      toolCase(
        'expands tabs',
        catTool,
        { showTabs: true },
        { stdin: 'a\tb\n', stdoutContains: 'a^Ib' },
      ),
      toolCase(
        'marks non-printing bytes',
        catTool,
        { showNonPrinting: true },
        { stdin: 'a\u0001b\n', stdoutContains: '^A' },
      ),
      toolCase(
        'rejects a request without input',
        catTool,
        {},
        'invalid',
      ),
    ],
  ],
  [
    'head and tail cover quiet, bytes, stdin and option errors',
    async (): Promise<CaseContext> => await fixture({ alpha: '1\n2\n3\n' }),
    [
      toolCase(
        'head suppresses headers when quiet',
        headTool,
        {
          lines: magic1,
          paths: ['alpha', 'alpha'],
          quiet: true,
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).not.toContain('==>');
          },
        },
      ),
      toolCase(
        'head reads bytes from stdin',
        headTool,
        { bytes: magic2 },
        { stdin: 'abcdef', stdoutEquals: 'ab' },
      ),
      toolCase(
        'head reads lines from stdin',
        headTool,
        { lines: magic1 },
        { stdin: 'a\nb\n', stdoutEquals: 'a\n' },
      ),
      toolCase(
        'head skips leading lines',
        headTool,
        {
          lines: magic2,
          paths: ['alpha'],
          skip: magic1,
        },
        { stdoutEquals: '2\n3\n' },
      ),
      toolCase(
        'head skips past the end',
        headTool,
        {
          lines: magic2,
          paths: ['alpha'],
          skip: magic10,
        },
        { stdoutEquals: '' },
      ),
      toolCase(
        'head skips lines from stdin',
        headTool,
        { lines: magic1, skip: magic1 },
        { stdin: 'a\nb\nc\n', stdoutEquals: 'b\n' },
      ),
      toolCase(
        'head skips an unterminated line',
        headTool,
        { lines: magic1, skip: magic1 },
        { stdin: 'a\nb', stdoutEquals: 'b' },
      ),
      toolCase(
        'head rejects skip with bytes',
        headTool,
        {
          bytes: magic1,
          paths: ['alpha'],
          skip: magic1,
        },
        'invalid',
      ),
      toolCase(
        'head rejects lines with bytes',
        headTool,
        {
          bytes: magic1,
          lines: magic1,
          paths: ['alpha'],
        },
        'invalid',
      ),
      toolCase(
        'tail suppresses headers when quiet',
        tailTool,
        {
          lines: magic1,
          paths: ['alpha', 'alpha'],
          quiet: true,
        },
        {
          check: (result): void => {
            expect(result.result.stdout.toString()).not.toContain('==>');
          },
        },
      ),
      toolCase(
        'tail reads bytes from stdin',
        tailTool,
        { bytes: magic2 },
        { stdin: 'abcdef', stdoutEquals: 'ef' },
      ),
      toolCase(
        'tail rejects lines with bytes',
        tailTool,
        {
          bytes: magic1,
          lines: magic1,
          paths: ['alpha'],
        },
        'invalid',
      ),
    ],
  ],
];

describe('text option coverage', (): void => {
  register(TABLES);
});
