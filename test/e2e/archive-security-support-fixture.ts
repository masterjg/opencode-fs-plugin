import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { Fixture } from './archive-security-support-model.js';
import { makeRoot } from '../helpers.js';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';

/** Creates a sandbox with an external directory and target file. */
export const fixture = async (): Promise<Fixture> => {
  const [root, outside]: [string, string] = await Promise.all([
    makeRoot('fs-sec-archive-'),
    makeRoot('fs-sec-archive-out-'),
  ]);
  runtimeRoots().push(root, outside);
  const outsideFile: string = path.join(outside, 'target.txt');
  await fs.writeFile(outsideFile, 'outside-original');
  const sb = await Sandbox.create(root);
  return {
    outside,
    outsideFile,
    root,
    sb,
  };
};

/** Writes bytes into an archive path below a root. */
export const writeArchive = async function writeArchive(
  root: string,
  [archive, bytes]: DeepReadonly<readonly [string, string | Buffer | Promise<Buffer>]>,
): Promise<void> {
  await fs.writeFile(path.join(root, archive), await bytes);
};

/** Copies an archive outside and replaces it with a symlink. */
export const externalArchive = async (
  root: string,
  outside: string,
  archive: string,
): Promise<void> => {
  const external: string = path.join(outside, archive);
  await fs.copyFile(path.join(root, archive), external);
  await fs.symlink(external, path.join(root, `archive${path.extname(archive)}`));
};

const dirLink = async (link: string, target: string): Promise<void> => {
  await fs.symlink(
    target,
    link,
    'dir',
  );
};

/** Creates an extraction output directory with a symlink trap. */
export const trap = async (root: string, [name, target]: readonly [string, string]): Promise<void> => {
  await fs.mkdir(path.join(root, 'out'));
  await dirLink(path.join(
    root,
    'out',
    name,
  ), target);
};
