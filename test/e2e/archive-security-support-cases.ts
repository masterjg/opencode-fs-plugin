import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type ArchiveCase,
  type Fixture,
  type Format,
  type FormatLabel,
  FORMATS,
  type Member,
} from './archive-security-support-model.js';
import {
  denied,
  external,
  file,
  missing,
} from './archive-security-support-assert.js';
import { deniedRun, run } from './archive-security-support-gate.js';
import { dirLink, writeArchive } from './archive-security-support-fixture.js';
import { type GatedRun, runGated } from '../gated.js';
import { magic0o100644, magic0o120777 } from '../magic-numbers.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { encodeCpio } from './archive-security-support-encode.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { stringArrayOf } from '../values.js';
import { tarTool } from '../../src/tools/tar.js';

/**
 * Returns the permission action for an archive format.
 *
 * @param label - Archive format.
 * @returns The permission action.
 */
export const action = (label: FormatLabel): string => {
  if (label === 'zip') {
    return 'fs_unzip';
  }
  return `fs_${label}`;
};

/**
 * Returns the archive file name for a base name and format.
 *
 * @param label - Archive format.
 * @param base - Base name.
 * @returns The archive name.
 */
export const archiveOf = (label: FormatLabel, base: string): string => `${base}.${FORMATS[label].extension}`;

/**
 * Adds the explicit create or extract mode when the format needs it.
 *
 * @param format - Archive format description.
 * @param mode - Operation mode.
 * @param input - Operation input.
 * @returns The input with mode when required.
 */
const withMode = (
  format: DeepReadonly<Format>,
  mode: 'create' | 'extract',
  input: DeepReadonly<Record<string, unknown>>,
): Record<string, unknown> => {
  if (format.explicitMode) {
    return { mode, ...input };
  }
  return input;
};

/**
 * Builds an archive create call for a format.
 *
 * @param label - Archive format.
 * @param archive - Archive name.
 * @returns The create input.
 */
export const createThrough = (label: FormatLabel, archive: string): Record<string, unknown> => {
  const body: Record<string, unknown> = label === 'ar' ? { paths: ['member.txt'] } : { input: 'x', member: 'member' };
  return withMode(
    FORMATS[label],
    'create',
    { archive, ...body },
  );
};

/**
 * Builds an archive extraction call for a format.
 *
 * @param label - Archive format.
 * @param archive - Archive name.
 * @param extra - Extra extract options.
 * @returns The extract input.
 */
export const extractOf = (
  label: FormatLabel,
  archive: string,
  extra: DeepReadonly<Record<string, unknown>> = {},
): Record<string, unknown> =>
  withMode(FORMATS[label], 'extract', {
    archive,
    directory: 'out',
    ...extra,
  });

/**
 * Builds one archive round-trip case.
 *
 * @param label - Archive format.
 * @param base - Base archive name.
 * @param create - Create input overrides.
 * @param extract - Extract input overrides.
 * @returns The archive case.
 */
export const row = function row(
  label: FormatLabel,
  base: string,
  create: DeepReadonly<Record<string, unknown>>,
  extract: DeepReadonly<Record<string, unknown>> = {},
): ArchiveCase {
  const archive: string = archiveOf(label, base);
  const { createSpec, extractSpec }: Format = FORMATS[label];
  return {
    create: withMode(
      FORMATS[label],
      'create',
      { archive, ...create },
    ),
    createSpec,
    extract: extractOf(
      label,
      archive,
      extract,
    ),
    extractSpec,
    label,
  };
};

/**
 * Builds one archive case per format.
 *
 * @param labels - Formats to include.
 * @param base - Base archive name.
 * @param create - Create input overrides.
 * @returns The archive cases.
 */
export const rows = (
  labels: readonly FormatLabel[],
  base: string,
  create: DeepReadonly<Record<string, unknown>>,
): ArchiveCase[] => labels.map((label: FormatLabel): ArchiveCase => row(
  label,
  base,
  create,
));

/**
 * Creates then extracts one archive case.
 *
 * @param testCase - Archive case.
 * @param sb - Target sandbox.
 * @returns Resolves after both operations.
 */
export const createThenExtract = async (
  testCase: DeepReadonly<ArchiveCase>,
  sb: DeepReadonly<Sandbox>,
): Promise<void> => {
  await run(
    testCase.createSpec,
    testCase.create,
    sb,
  );
  await run(
    testCase.extractSpec,
    testCase.extract,
    sb,
  );
};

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
  const create: Record<string, unknown>
    = directory === NO_VALUE
      ? {
        archive,
        mode: 'create',
        paths,
      }
      : {
        archive,
        directory,
        mode: 'create',
        paths,
      };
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

/**
 * Verifies root and child extraction symlink escapes are blocked.
 *
 * @param testCase - Archive case.
 * @param fixture - Test fixture.
 * @returns Resolves after checking.
 */
export const rootAndChild = async function rootAndChild(
  testCase: DeepReadonly<ArchiveCase>,
  fixture: DeepReadonly<Fixture>,
): Promise<void> {
  const {
    root,
    outside,
    sb,
  }: Fixture = fixture;
  await dirLink(path.join(root, 'out'), outside);
  denied(await deniedRun(
    testCase.extractSpec,
    testCase.extract,
    sb,
  ));
  await missing(path.join(outside, 'dir/file'));
  await fs.rm(path.join(root, 'out'), { force: true, recursive: true });
  await fs.mkdir(path.join(root, 'out'));
  await dirLink(path.join(root, 'out/dir'), outside);
  external(await deniedRun(
    testCase.extractSpec,
    testCase.extract,
    sb,
  ), outside);
  await file(path.join(outside, 'target.txt'), 'outside-original');
  await missing(path.join(outside, 'file'));
};
