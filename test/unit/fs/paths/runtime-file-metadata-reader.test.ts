import * as path from 'node:path';
import { expect, it } from 'vitest';
import { fileMetadataSupport } from '@support/fs/file-metadata-support.js';
import { NO_VALUE } from '@/core/no-value.js';
import { NotFoundTolerantStatsReader } from '@/core/fs/paths/metadata/not-found-tolerant-stats-reader.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { Stats } from 'node:fs';

it('reads existence, optional lstat, and maps lookup failures', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({
    link,
    reader,
    root,
    write,
  }): Promise<void> => {
    const file: string = await write('file.txt', 'x');
    expect(await reader.exists(file)).toBe(true);
    expect(await reader.pathExists(file)).toBe(true);
    expect((await reader.optionalLstat(file))?.isFile()).toBe(true);
    const missing: string = path.join(root, 'missing');
    expect(await reader.exists(missing)).toBe(false);
    expect(await reader.pathExists(missing)).toBe(false);
    expect(await reader.optionalLstat(missing)).toBe(NO_VALUE);
    await fileMetadataSupport.createLoop(link, root);
    const looping: string = path.join(
      root,
      'a',
      'inner',
    );
    await expect(reader.exists(looping)).rejects.toMatchObject({ code: 'access' });
    await expect(reader.optionalLstat(looping)).rejects.toMatchObject({ code: 'access' });
    expect(await reader.pathExists(looping)).toBe(false);
  });
});

it('resolves real paths and maps missing and failing targets', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({
    link,
    reader,
    root,
    runtime,
  }): Promise<void> => {
    const real: string = await runtime.fs.realpath(root);
    expect(await reader.realpathOr(root, fileMetadataSupport.missingError)).toBe(real);
    await expect(reader.realpathOr(
      path.join(root, 'missing'),
      fileMetadataSupport.missingError,
    )).rejects.toMatchObject({ code: 'not-found', message: 'missing path' });
    await fileMetadataSupport.createLoop(link, root);
    await expect(reader.realpathOr(
      path.join(
        root,
        'a',
        'inner',
      ),
      fileMetadataSupport.missingError,
    )).rejects.toMatchObject({ code: 'access' });
  });
});

it('asserts reference metadata and reads symlink referent ids', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({
    gate,
    reader,
    root,
    sandbox,
    write,
  }): Promise<void> => {
    const file: string = await write('target.txt', 'hello');
    const stats: Stats = await reader.referenceStats(
      sandbox,
      gate,
      'target.txt',
    );
    expect(stats.isFile()).toBe(true);
    expect(gate.requests[SequenceIndexes.first]?.[SequenceIndexes.first]).toMatchObject({
      boundary: root,
      target: { full: file },
    });
    const referent = await reader.symlinkReferent(sandbox, 'target.txt');
    expect(referent).toEqual({
      dev: stats.dev,
      ino: stats.ino,
    });
    expect(await reader.symlinkReferent(sandbox, 'missing')).toBe(NO_VALUE);
  });
});

it('propagates non-missing symlink referent errors', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({
    link,
    reader,
    root,
    sandbox,
  }): Promise<void> => {
    await fileMetadataSupport.createLoop(link, root);
    await expect(reader.symlinkReferent(sandbox, 'a')).rejects.toMatchObject({ code: 'access' });
    const raw = sandboxOverrideSupport.override(sandbox, {
      /**
       * Resolves the follow.
       */
      resolveFollow: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('raw');
      },
    });
    await expect(reader.symlinkReferent(raw, 'target.txt')).rejects.toThrow('raw');
  });
});

const optionalReader = new NotFoundTolerantStatsReader();

it('reads optional sandbox metadata and tolerates not-found', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({
    root,
    sandbox,
    write,
  }): Promise<void> => {
    const file: string = await write('file.txt', 'x');
    expect((await optionalReader.read(
      sandbox,
      file,
      'file.txt',
    ))?.isFile()).toBe(true);
    const missing: string = path.join(root, 'missing');
    expect(await optionalReader.read(
      sandbox,
      missing,
      'missing',
    )).toBe(NO_VALUE);
  });
});

it('propagates sandbox access errors during optional lstat', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({
    link,
    root,
    sandbox,
  }): Promise<void> => {
    await fileMetadataSupport.createLoop(link, root);
    await expect(optionalReader.read(
      sandbox,
      path.join(
        root,
        'a',
        'inner',
      ),
      'inner',
    ))
      .rejects.toMatchObject({ code: 'access' });
  });
});

it('propagates raw optional lstat failures', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({ root, sandbox }): Promise<void> => {
    const raw = sandboxOverrideSupport.override(sandbox, {
      /**
       * Handles the lstat operation.
       */
      lstat: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('raw lstat');
      },
    });
    await expect(optionalReader.read(
      raw,
      root,
      'root',
    )).rejects.toThrow('raw lstat');
  });
});
