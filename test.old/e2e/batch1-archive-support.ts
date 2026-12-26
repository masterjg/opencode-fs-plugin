import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { runnerFor, sandboxSetup } from './batch1-suite.js';
import { arTool } from '../../src/tools/ar.js';
import type { CaseContext } from '../cases.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

/** Creates an archive fixture sandbox. */
export const setup = sandboxSetup('fs-batch1-archive-');
export const cpioRun: ReturnType<typeof runnerFor> = runnerFor(cpioTool);
const arRun = runnerFor(arTool);

/** Seeds two ar members and archives them. */
export const memberArchive = async function memberArchive(
  { root, sb }: DeepReadonly<CaseContext>,
): Promise<void> {
  await fs.writeFile(path.join(root, 'a.txt'), 'alpha\n');
  await fs.writeFile(path.join(root, 'b.txt'), 'beta\n');
  const req: Record<string, unknown> = { ...{ archive: 'lib.a' }, ...{ mode: 'create', paths: ['a.txt', 'b.txt'] } };
  await arRun(sb, req);
};

const TREE_ROOT: string = 'tree';

/** Seeds a tree with a nested file and a symlink, then archives it. */
export const treeArchive = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const base: string = path.join(root, TREE_ROOT);
  await fs.mkdir(path.join(base, 'sub'), { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(base, 'a'), 'a\n'),
    fs.writeFile(path.join(base, 'sub/b'), 'b\n'),
    fs.symlink('a', path.join(base, 'link')),
  ]);
  const request: Record<string, unknown> = { ...{ archive: 'tree.cpio', mode: 'create' }, ...{ paths: ['tree'] } };
  await cpioRun(sb, request);
};
