import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { defineToolCases, toolCase } from '../cases.js';
import {
  magic0,
  magic1,
  magic2,
  magic4,
  magic8,
} from '../magic-numbers.js';
import { ddTool } from '../../src/tools/dd.js';
import { expect } from 'vitest';
import { makeSandbox } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

const setup = async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return await makeSandbox('fs-batch1-owner-dd-');
};

defineToolCases('owner and dd cases', setup, [
  toolCase(
    'copies blocks with count',
    ddTool,
    {
      blockSize: magic4,
      count: magic2,
      input: 'in',
      output: 'out',
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'in'), '0123456789');
      },
      file: { content: '01234567', path: 'out' },
      metadata: { bytes: magic8, records: magic2 },
    },
  ),
  toolCase(
    'copies blocks with skip',
    ddTool,
    {
      blockSize: magic4,
      count: magic1,
      input: 'in',
      output: 'skip',
      skip: magic1,
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'in'), '0123456789');
      },
      file: { content: '4567', path: 'skip' },
    },
  ),
  toolCase(
    'seeks over the output',
    ddTool,
    {
      blockSize: magic2,
      count: magic1,
      input: 'in',
      output: 'seek',
      seek: magic1,
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'in'), '0123456789');
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.readFile(path.join(root, 'seek'))).subarray(magic0, magic2)).toEqual(Buffer.alloc(magic2));
      },
    },
  ),
  toolCase(
    'prints block status',
    ddTool,
    {
      blockSize: magic4,
      count: magic1,
      input: 'in',
      status: true,
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'in'), '0123456789');
      },
      stdoutContains: 'bytes copied',
    },
  ),
  toolCase(
    'copies stdin to stdout',
    ddTool,
    { blockSize: magic2 },
    { stdin: 'abcdef', stdoutEquals: 'abcdef' },
  ),
  toolCase(
    'rejects a missing block size',
    ddTool,
    {},
    'invalid',
  ),
]);
