import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { makeSandbox, runSpec } from '../helpers.js';
import type { CaseContext } from '../cases.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

type FixtureHook = (context: DeepReadonly<CaseContext>) => Promise<void>;

/** Creates an empty fixture sandbox. */
export const setup: () => Promise<CaseContext> = async (): Promise<CaseContext> => await makeSandbox('fs-batch1-cov-');

const writeOne = (
  name: string,
  content: DeepReadonly<string | Buffer>,
): FixtureHook => async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, name), content);
};

/** Fixture hooks shared by the coverage cases. */
export const FIXTURES: {
  readonly archive: (context: DeepReadonly<CaseContext>) => Promise<void>;
  readonly one: (name: string, content: DeepReadonly<string | Buffer>) => FixtureHook;
  readonly pair: (context: DeepReadonly<CaseContext>) => Promise<void>;
} = {
  archive: async (context: DeepReadonly<CaseContext>): Promise<void> => {
    await FIXTURES.one('seed', 'x')(context);
    await runSpec(
      cpioTool,
      {
        archive: 'a.cpio',
        input: 'x',
        member: 'm',
        mode: 'create',
      },
      context.sb,
    );
  },
  one: writeOne,
  pair: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await fs.writeFile(path.join(root, 'a'), 'a\n');
    await fs.writeFile(path.join(root, 'b'), 'b\n');
  },
};
