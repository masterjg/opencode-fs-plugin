import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0o040300,
  magic0o040755,
  magic0o311,
  magic0o755,
} from '../magic-numbers.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';

type DirAlias = readonly [
  string,
  string,
  string,
];

const dirMembers = (alias: string): readonly support.Member[] => [
  {
    directory: true,
    mode: magic0o040300,
    name: 'd',
  },
  {
    directory: true,
    mode: magic0o040755,
    name: alias,
  },
];

const duplicateDirCase = async (
  fixture: DeepReadonly<support.Fixture>,
  entry: DeepReadonly<DirAlias>,
): Promise<void> => {
  const [
    archive,
    directory,
    alias,
  ] = entry;
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    archive,
    support.encodeCpio(dirMembers(alias)),
  );
  await support.run(
    cpioTool,
    {
      archive,
      directory,
      mode: 'extract',
    },
    sb,
  );
  await support.mode(path.join(
    root,
    directory,
    'd',
  ), magic0o755);
};

/** Tests that only the last duplicate directory mode applies. */
export const duplicateDirModeTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const aliases: readonly DirAlias[] = [
    [
      'duplicate-dir.cpio',
      'out',
      'd',
    ],
    [
      'alias-dir.cpio',
      'alias-out',
      './d',
    ],
  ];
  await eachSequential(aliases, async (entry: DeepReadonly<DirAlias>): Promise<void> => {
    await duplicateDirCase(fixture, entry);
  });
};

/** Tests updating an existing unreadable directory mode. */
export const unreadableDirTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'unreadable.cpio',
    support.encodeCpio([
      {
        directory: true,
        mode: magic0o040755,
        name: 'd',
      },
    ]),
  );
  await fs.mkdir(path.join(root, 'out/d'), { recursive: true });
  await fs.chmod(path.join(root, 'out/d'), magic0o311);
  await support.run(
    cpioTool,
    {
      archive: 'unreadable.cpio',
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  await support.mode(path.join(root, 'out/d'), magic0o755);
};

