import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import { arTool } from '../../src/tools/ar.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { ddTool } from '../../src/tools/dd.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { tarTool } from '../../src/tools/tar.js';
import { teeTool } from '../../src/tools/tee.js';
import { writeFully } from '../../src/core/safe-output.js';

/** Tests gating a cpio file source by its containing external directory. */
export const cpioSourceTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  await support.untouched(
    cpioTool,
    {
      archive: 'source.cpio',
      directory: fixture.outside,
      mode: 'create',
      paths: [fixture.outsideFile],
    },
    fixture,
  );
  await support.missing(path.join(fixture.root, 'source.cpio'));
};

/** Tests stable not-file codes for ar and dd directory outputs. */
export const notFileCodesTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'member.a',
    support.arArchive('file', Buffer.from('x')),
  );
  await fs.mkdir(path.join(root, 'archive-out/file'), { recursive: true });
  await support.run(
    arTool,
    {
      archive: 'member.a',
      directory: 'archive-out',
      mode: 'extract',
    },
    sb,
    'not-file',
  );
  await fs.writeFile(path.join(root, 'data'), 'x');
  await fs.mkdir(path.join(root, 'dd-out'));
  await support.run(
    ddTool,
    { input: 'data', output: 'dd-out' },
    sb,
    'not-file',
  );
};

/** Tests retrying partial writes and rejecting zero progress. */
export const partialWritesTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root } = fixture;
  const partial = support.partialWriter();
  const proxied = await support.writeHandleProxy(root, partial.write);
  try {
    await writeFully(
      proxied.handle,
      Buffer.from('abcdef'),
      magic0,
    );
  } finally {
    await proxied.close();
  }
  expect(partial.target.toString('utf8')).toBe('abcdef');
  const stuck = await support.writeHandleProxy(root, support.stuckWriter);
  const failing = await support.writeHandleProxy(root, support.failingWriter);
  await eachSequential([stuck, failing], async (entry): Promise<void> => {
    try {
      await expect(writeFully(
        entry.handle,
        Buffer.from('x'),
        magic0,
      )).rejects.toMatchObject({ code: 'io' });
    } finally {
      await entry.close();
    }
  });
};

/** Tests surfacing an aborted signal as interrupted before writing. */
export const interruptedWriteTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const controller: AbortController = new AbortController();
  controller.abort();
  await support.interrupted(
    teeTool,
    { content: 'x', paths: ['aborted'] },
    sb,
    controller.signal,
  );
  await support.missing(path.join(root, 'aborted'));
  await fs.writeFile(path.join(root, 'input'), 'x');
  await support.interrupted(
    cpioTool,
    {
      archive: 'aborted.cpio',
      mode: 'create',
      paths: ['input'],
    },
    sb,
    controller.signal,
  );
  await support.missing(path.join(root, 'aborted.cpio'));
};

type TarNameRow = readonly [
  string,
  readonly string[],
  string | undefined,
];

const tarCreateRows = (root: string): readonly TarNameRow[] => [
  [
    'base.tar',
    ['dir/sub'],
    'base',
  ],
  [
    'nested.tar',
    ['dir/sub'],
    NO_VALUE,
  ],
  [
    'absolute.tar',
    [path.join(root, 'base/dir/sub')],
    'base',
  ],
  [
    'absolute-root.tar',
    [path.join(root, 'dir/sub')],
    'base',
  ],
];

/** Tests tar create directory and nested source member names. */
export const tarCreateNamesTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await fs.mkdir(path.join(root, 'base/dir/sub'), { recursive: true });
  await fs.writeFile(path.join(root, 'base/dir/sub/file'), 'base');
  await fs.mkdir(path.join(root, 'dir/sub'), { recursive: true });
  await fs.writeFile(path.join(root, 'dir/sub/file'), 'nested');
  const rows: readonly TarNameRow[] = tarCreateRows(root);
  await eachSequential(rows, async ([
    archiveName,
    paths,
    directory,
  ]): Promise<void> => {
    expect(await support.tarMembers(
      sb,
      archiveName,
      paths,
      directory,
    )).toEqual(['dir/sub', 'dir/sub/file']);
  });
  await support.run(
    tarTool,
    {
      archive: 'base.tar',
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  await support.file(path.join(root, 'out/dir/sub/file'), 'base');
};
