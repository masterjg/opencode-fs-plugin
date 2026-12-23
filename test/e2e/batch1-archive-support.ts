import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { makeSandbox, runSpec } from '../helpers.js';
import { arTool } from '../../src/tools/ar.js';
import type { CaseContext } from '../cases.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

/** Creates an archive fixture sandbox. */
export const setup = async function setup(): Promise<CaseContext> {
  return await makeSandbox('fs-batch1-archive-');
};

/** Seeds a tree with a nested file and a symlink, then archives it. */
export const treeArchive = async function treeArchive({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  const base = path.join(root, 'tree');
  await fs.mkdir(path.join(base, 'sub'), { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(base, 'a'), 'a\n'),
    fs.writeFile(path.join(base, 'sub/b'), 'b\n'),
    fs.symlink('a', path.join(base, 'link')),
  ]);
  const request = {
    archive: 'tree.cpio',
    mode: 'create',
    paths: ['tree'],
  };
  await runSpec(
    cpioTool,
    request,
    sb,
  );
};

/** Seeds two ar members and archives them. */
export const memberArchive = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await Promise.all([
    fs.writeFile(path.join(root, 'a.txt'), 'alpha\n'),
    fs.writeFile(path.join(root, 'b.txt'), 'beta\n'),
  ]);
  await runSpec(
    arTool,
    {
      archive: 'lib.a',
      mode: 'create',
      paths: ['a.txt', 'b.txt'],
    },
    sb,
  );
};
