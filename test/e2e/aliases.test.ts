import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  type CaseExpectation,
  defineToolCases,
  toolCase,
} from '../cases.js';
import { catTool } from '../../src/tools/cat.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { findTool } from '../../src/tools/find.js';
import { grepTool } from '../../src/tools/grep.js';
import { hashTool } from '../../src/tools/hash.js';
import { lnTool } from '../../src/tools/ln.js';
import { lsTool } from '../../src/tools/ls.js';
import { magic1 } from '../magic-numbers.js';
import { makeSandbox } from '../helpers.js';
import { mkdirTool } from '../../src/tools/mkdir.js';
import { mvTool } from '../../src/tools/mv.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { sedTool } from '../../src/tools/sed.js';
import { statTool } from '../../src/tools/stat.js';
import { teeTool } from '../../src/tools/tee.js';

/**
 * Creates a sandbox with the alias fixture files.
 *
 * @returns
 */
const setup = async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const sandbox: { root: string; sb: Sandbox } = await makeSandbox('fs-alias-');
  await fs.writeFile(path.join(sandbox.root, 'a.txt'), 'hello\n');
  await fs.writeFile(path.join(sandbox.root, 'g.txt'), 'one\ntwo\n');
  return sandbox;
};

const statPathExpectation: CaseExpectation = { metadata: { paths: ['a.txt'] }, stdoutContains: 'a.txt' };

defineToolCases('alias cases', setup, [
  toolCase(
    'stat accepts path',
    statTool,
    { path: 'a.txt' },
    statPathExpectation,
  ),
  toolCase(
    'stat rejects an empty path list',
    statTool,
    {},
    'invalid',
  ),
  toolCase(
    'ls accepts path',
    lsTool,
    { path: 'a.txt' },
    { stdoutContains: 'a.txt' },
  ),
  toolCase(
    'cat accepts path',
    catTool,
    { path: 'a.txt' },
    { stdoutEquals: 'hello\n' },
  ),
  toolCase(
    'find accepts path',
    findTool,
    { name: 'a.txt', path: '.' },
    { stdoutContains: 'a.txt' },
  ),
  toolCase(
    'tee accepts path with content',
    teeTool,
    { content: 'new\n', path: 'new.txt' },
    { file: { content: 'new\n', path: 'new.txt' } },
  ),
  toolCase(
    'tee accepts content without paths',
    teeTool,
    { content: 'pass\n' },
    { metadata: { files: [] }, stdoutEquals: 'pass\n' },
  ),
  toolCase(
    'hash accepts paths',
    hashTool,
    { paths: ['a.txt'] },
    { stdoutMatches: /[0-9a-f]{64}/u },
  ),
  toolCase(
    'hash accepts path',
    hashTool,
    { path: 'a.txt' },
    { stdoutMatches: /[0-9a-f]{64}/u },
  ),
  toolCase(
    'hash accepts files',
    hashTool,
    { files: ['a.txt'] },
    { stdoutMatches: /[0-9a-f]{64}/u },
  ),
  toolCase(
    'hash reads stdin when no files are given',
    hashTool,
    {},
    { stdin: 'hello\n', stdoutContains: '  -' },
  ),
  toolCase(
    'mkdir creates every paths entry',
    mkdirTool,
    { paths: ['d1', 'd2'] },
    {
      exists: [
        { path: 'd1', value: true },
        { path: 'd2', value: true },
      ],
      metadata: { created: true, paths: ['d1', 'd2'] },
    },
  ),
  toolCase(
    'mkdir rejects path combined with paths',
    mkdirTool,
    { path: 'd1', paths: ['d2'] },
    'invalid',
  ),
  toolCase(
    'mkdir rejects an empty request',
    mkdirTool,
    {},
    'invalid',
  ),
  toolCase(
    'cp accepts source',
    cpTool,
    { destination: 'b.txt', source: 'a.txt' },
    { file: { content: 'hello\n', path: 'b.txt' } },
  ),
  toolCase(
    'cp rejects an empty source list',
    cpTool,
    { destination: 'b.txt' },
    'invalid',
  ),
  toolCase(
    'mv accepts source',
    mvTool,
    { destination: 'd.txt', source: 'c.txt' },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.writeFile(path.join(root, 'c.txt'), 'move\n');
      },
      exists: [{ path: 'c.txt', value: false }],
      file: { content: 'move\n', path: 'd.txt' },
    },
  ),
  toolCase(
    'mv rejects an empty source list',
    mvTool,
    { destination: 'd.txt' },
    'invalid',
  ),
  toolCase(
    'ln accepts source',
    lnTool,
    {
      destination: 'link',
      source: 'a.txt',
      symbolic: true,
    },
    { symlink: { path: 'link', target: 'a.txt' } },
  ),
  toolCase(
    'ln rejects an empty source list',
    lnTool,
    { destination: 'link' },
    'invalid',
  ),
  toolCase(
    'sed accepts expression without script',
    sedTool,
    { expression: 's/hello/bye/', path: 'a.txt' },
    { stdoutEquals: 'bye\n' },
  ),
  toolCase(
    'sed rejects a request with no script or expression',
    sedTool,
    { paths: ['a.txt'] },
    'invalid',
  ),
  toolCase(
    'grep limits matches with limit',
    grepTool,
    {
      limit: magic1,
      path: 'g.txt',
      pattern: '.+',
    },
    { stdoutTrimEquals: 'one' },
  ),
  toolCase(
    'grep stops filesWithMatches at limit',
    grepTool,
    {
      filesWithMatches: true,
      limit: magic1,
      path: 'g.txt',
      pattern: '.+',
    },
    { stdoutContains: 'g.txt' },
  ),
]);
