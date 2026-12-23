import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { defineToolCases, toolCase } from '../cases.js';
import {
  magic1,
  magic2,
  magic4,
} from '../magic-numbers.js';
import { expect } from 'vitest';
import { odTool } from '../../src/tools/od.js';
import { setup } from './batch1-binary-support.js';
import { stringsTool } from '../../src/tools/strings.js';

defineToolCases('binary tool cases', setup, [
  toolCase(
    'dumps hex with offsets',
    odTool,
    { paths: ['data'], width: magic4 },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'data'), 'hello\n');
      },
      check: (result): void => {
        const out: string = result.result.stdout.toString();
        expect(out).toMatch(/00000000: 6865 6c6c\s+hell/u);
        expect(out).toContain('00000004: 6f0a');
      },
    },
  ),
  toolCase(
    'slices the dump',
    odTool,
    {
      length: magic2,
      offset: magic1,
      paths: ['data'],
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'data'), 'hello\n');
      },
      stdoutContains: '656c',
    },
  ),
  toolCase(
    'filters printable runs',
    stringsTool,
    {},
    { stdin: 'abc\0hello world\0xy', stdoutEquals: 'hello world\n' },
  ),
  toolCase(
    'honors the minimum run length',
    stringsTool,
    { minLength: magic2 },
    { stdin: 'abc\0hello\0', stdoutEquals: 'abc\nhello\n' },
  ),
]);
