import { defineToolCases, toolCase } from '../cases.js';
import {
  magic3,
  magic5,
} from '../magic-numbers.js';
import { seed, setup } from './batch1-text-support.js';
import { commTool } from '../../src/tools/comm.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { nlTool } from '../../src/tools/nl.js';
import { pasteTool } from '../../src/tools/paste.js';
import { revTool } from '../../src/tools/rev.js';
import type { RunSpecResult } from '../helpers.js';
import { tacTool } from '../../src/tools/tac.js';

defineToolCases('tac, rev and nl', setup, [
  toolCase(
    'reverses lines and characters',
    tacTool,
    {},
    { stdin: 'a\nb\n', stdoutEquals: 'b\na\n' },
  ),
  toolCase(
    'reverses lines without a trailing newline',
    tacTool,
    {},
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(result.result.stdout.toString()).toBe('b\na\n');
      },
      stdin: 'a\nb',
    },
  ),
  toolCase(
    'reverses characters',
    revTool,
    {},
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(result.result.stdout.toString()).toBe('ba\ndc');
      },
      stdin: 'ab\ncd',
    },
  ),
  toolCase(
    'numbers lines with width, start and separator',
    nlTool,
    {},
    { stdin: 'a\n\nb\n', stdoutEquals: '     1\ta\n       \n     2\tb\n' },
  ),
  toolCase(
    'numbers every line from a start with width and separator',
    nlTool,
    {
      all: true,
      separator: ':',
      start: magic5,
      width: magic3,
    },
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(result.result.stdout.toString()).toBe('  5:a\n  6:\n  7:b\n');
      },
      stdin: 'a\n\nb\n',
    },
  ),
]);

defineToolCases('paste and comm', setup, [
  toolCase(
    'merges files in parallel and serial mode',
    pasteTool,
    { delimiters: ':', paths: ['first', 'second'] },
    { before: seed({ first: 'a\nb\n', second: '1\n2\n3\n' }), stdoutEquals: 'a:1\nb:2\n:3\n' },
  ),
  toolCase(
    'cycles delimiters in serial mode',
    pasteTool,
    {
      delimiters: ':-',
      paths: ['first'],
      serial: true,
    },
    { before: seed({ first: 'a\nb\n' }), stdoutEquals: 'a:b\n' },
  ),
  toolCase(
    'pastes stdin serially',
    pasteTool,
    { serial: true },
    { stdin: 'x\ny\n', stdoutEquals: 'x\ty\n' },
  ),
  toolCase(
    'compares sorted files with column suppression',
    commTool,
    { left: 'left', right: 'right' },
    { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutEquals: 'a\n\tb\n\t\tc\n\td\ne\n' },
  ),
  toolCase(
    'suppresses the left and common columns',
    commTool,
    {
      left: 'left',
      right: 'right',
      suppress1: true,
      suppress3: true,
    },
    { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutEquals: 'b\nd\n' },
  ),
  toolCase(
    'suppresses the right and common columns',
    commTool,
    {
      left: 'left',
      right: 'right',
      suppress2: true,
      suppress3: true,
    },
    { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutEquals: 'a\ne\n' },
  ),
  toolCase(
    'joins common lines with a custom delimiter',
    commTool,
    {
      left: 'left',
      outputDelimiter: '|',
      right: 'right',
    },
    { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutContains: '||c' },
  ),
  toolCase(
    'keeps the common column when only the left is suppressed',
    commTool,
    {
      left: 'left',
      right: 'right',
      suppress1: true,
    },
    {
      before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }),
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(result.result.stdout.toString()).toContain('b');
        expect(result.result.stdout.toString()).toContain('c');
      },
    },
  ),
  toolCase(
    'keeps the left column when only the right is suppressed',
    commTool,
    {
      left: 'left',
      right: 'right',
      suppress2: true,
    },
    { before: seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' }), stdoutContains: 'a' },
  ),
]);
