import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { makeSandbox } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Creates a sandbox with the alias fixture files. */
export const setup = async function setup(): Promise<{ root: string; sb: Sandbox }> {
  const sandbox: { root: string; sb: Sandbox } = await makeSandbox('fs-alias-');
  await fs.writeFile(path.join(sandbox.root, 'a.txt'), 'hello\n');
  await fs.writeFile(path.join(sandbox.root, 'g.txt'), 'one\ntwo\n');
  return sandbox;
};
