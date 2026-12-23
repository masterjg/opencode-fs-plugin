import { type GatedRun, runGated } from '../gated.js';
import { magic0o100644, magic0o120777 } from '../magic-numbers.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { encodeCpio } from './archive-security-support-encode.js';
import { expect } from 'vitest';
import type { Member } from './archive-security-support-model.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { run } from './archive-security-support-gate.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { stringArrayOf } from '../values.js';
import { tarTool } from '../../src/tools/tar.js';
import { writeArchive } from './archive-security-support-fixture.js';

/**
 * Lists cpio member names after creating an archive.
 *
 * @param sb - Target sandbox.
 * @param archive - Archive name.
 * @param paths - Source paths.
 * @returns The listed member names.
 */
export const cpioNames = async function cpioNames(
  sb: DeepReadonly<Sandbox>,
  archive: string,
  paths: readonly string[],
): Promise<string> {
  await run(
    cpioTool,
    {
      archive,
      mode: 'create',
      paths,
    },
    sb,
  );
  return (await runGated(
    cpioTool,
    { archive, mode: 'list' },
    sb,
  )).result?.stdout.toString() ?? '';
};

/**
 * Writes an archive and asserts cpio rejects it.
 *
 * @param root - Sandbox root.
 * @param sb - Target sandbox.
 * @param archive - Archive name.
 * @param bytes - Archive content.
 * @returns Resolves after checking.
 */
export const cpioRejected = async (
  root: string,
  sb: DeepReadonly<Sandbox>,
  archive: string,
  bytes: DeepReadonly<Buffer>,
): Promise<void> => {
  await writeArchive(
    root,
    archive,
    bytes,
  );
  expect((await runGated(
    cpioTool,
    { archive, mode: 'list' },
    sb,
  )).error).toMatchObject({ code: 'archive' });
};

/**
 * Builds a cpio archive with a symlink and a child member.
 *
 * @param root - Sandbox root.
 * @param archive - Archive name.
 * @param link - Symlink member name.
 * @param child - Child member name.
 * @param target - Symlink target.
 * @returns Resolves after writing.
 */
export const symlinkArchive = async (
  root: string,
  archive: string,
  link: string,
  child: string,
  target: string,
): Promise<void> => {
  const members: readonly Member[] = [
    {
      mode: magic0o120777,
      name: link,
      target,
    },
    {
      data: Buffer.from('pwned'),
      mode: magic0o100644,
      name: child,
    },
  ];
  await writeArchive(
    root,
    archive,
    encodeCpio(members),
  );
};

const tarCreateInput = (
  archive: string,
  paths: readonly string[],
  directory: string | undefined,
): Record<string, unknown> => {
  if (directory === NO_VALUE) {
    return {
      archive,
      mode: 'create',
      paths,
    };
  }
  return {
    archive,
    directory,
    mode: 'create',
    paths,
  };
};

/**
 * Lists tar member names after creating an archive.
 *
 * @param sb - Target sandbox.
 * @param archive - Archive name.
 * @param paths - Source paths.
 * @param directory - Optional base directory.
 * @returns The listed member names.
 */
export const tarMembers = async (
  sb: DeepReadonly<Sandbox>,
  archive: string,
  paths: readonly string[],
  directory: string | undefined,
): Promise<string[]> => {
  const create: Record<string, unknown> = tarCreateInput(
    archive,
    paths,
    directory,
  );
  await run(
    tarTool,
    create,
    sb,
  );
  const listed: GatedRun = await runGated(
    tarTool,
    { archive, mode: 'list' },
    sb,
  );
  return stringArrayOf(listed.result?.metadata.members, 'members');
};

export { rootAndChild } from './archive-security-support-cases-assertions.js';
