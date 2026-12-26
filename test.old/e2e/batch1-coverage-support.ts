import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileHook, sandboxSetup } from './batch1-suite.js';
import type { BeforeHook } from '../case-builder.js';
import type { CaseContext } from '../cases.js';
import { cpioRun } from './batch1-archive-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

type FixtureHook = BeforeHook;

/** Creates an empty fixture sandbox. */
export const setup = sandboxSetup('fs-batch1-cov-');

const writeOne = (name: string, content: DeepReadonly<string | Buffer>): FixtureHook => fileHook(name, content);

/** Fixture hooks shared by the coverage cases. */
export const FIXTURES: {
  readonly archive: FixtureHook;
  readonly one: (name: string, content: DeepReadonly<string | Buffer>) => FixtureHook;
  readonly pair: FixtureHook;
} = {
  archive: async (context: DeepReadonly<CaseContext>): Promise<void> => {
    await FIXTURES.one('seed', 'x')(context);
    const req: Record<string, unknown> = { ...{ archive: 'a.cpio', input: 'x' }, ...{ member: 'm', mode: 'create' } };
    await cpioRun(context.sb, req);
  },
  one: writeOne,
  pair: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await fs.writeFile(path.join(root, 'a'), 'a\n');
    await fs.writeFile(path.join(root, 'b'), 'b\n');
  },
};
