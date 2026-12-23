import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import {
  magic1,
  magic2,
  magic60,
} from '../magic-numbers.js';
import { memberArchive, setup } from './batch1-archive-support.js';
import { arTool } from '../../src/tools/ar.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

const writeLongName = async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'this-name-is-way-too-long-for-ar.txt'), 'x');
};

const writePlain = async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'plain'), 'not an ar');
};

const writeCorrupt = async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'corrupt'), `!<arch>\n${'x'.repeat(magic60)}`);
};

defineToolCases('archive tools', setup, [
  toolCase(
    'ar creates, lists and extracts members: create',
    arTool,
    {
      archive: 'lib.a',
      mode: 'create',
      paths: ['a.txt', 'b.txt'],
    },
    { before: memberArchive, metadata: { members: ['a.txt', 'b.txt'] } },
  ),
  toolCase(
    'ar creates, lists and extracts members: list',
    arTool,
    { archive: 'lib.a', mode: 'list' },
    { before: memberArchive, stdoutEquals: 'a.txt\nb.txt\n' },
  ),
  toolCase(
    'ar creates, lists and extracts members: extract',
    arTool,
    {
      archive: 'lib.a',
      directory: 'out',
      mode: 'extract',
    },
    {
      before: memberArchive,
      file: { content: 'alpha\n', path: 'out/a.txt' },
      metadata: { extracted: magic2 },
    },
  ),
  toolCase(
    'ar creates, lists and extracts members: filtered list',
    arTool,
    {
      archive: 'lib.a',
      members: ['b.txt'],
      mode: 'list',
    },
    { before: memberArchive, stdoutEquals: 'b.txt\n' },
  ),
  toolCase(
    'ar creates, lists and extracts members: filtered extract',
    arTool,
    {
      archive: 'lib.a',
      directory: 'one',
      members: ['a.txt'],
      mode: 'extract',
    },
    { before: memberArchive, metadata: { extracted: magic1 } },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: long name',
    arTool,
    {
      archive: 'bad.a',
      mode: 'create',
      paths: ['this-name-is-way-too-long-for-ar.txt'],
    },
    {
      before: writeLongName,
      error: 'invalid',
    },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: directory',
    arTool,
    {
      archive: 'bad.a',
      mode: 'create',
      paths: ['dir'],
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir'));
      },
      error: 'not-file',
    },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: missing paths',
    arTool,
    { archive: 'bad.a', mode: 'create' },
    'invalid',
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: plain text',
    arTool,
    { archive: 'plain', mode: 'list' },
    {
      before: writePlain,
      error: 'archive',
    },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: corrupt header',
    arTool,
    { archive: 'corrupt', mode: 'list' },
    {
      before: writeCorrupt,
      error: 'archive',
    },
  ),
]);
