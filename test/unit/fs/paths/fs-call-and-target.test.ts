import * as path from 'node:path';
import { expect, it } from 'vitest';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { fileMetadataSupport } from '@support/fs/file-metadata-support.js';
import { RuntimeFileTargetCreator } from '@/core/fs/paths/operations/runtime-file-target-creator.js';
import type { Stats } from 'node:fs';

const errors = new ErrnoErrorNormalizer();
const calls = new ErrorMappingFsCallRunner(errors);
const creator = new RuntimeFileTargetCreator(calls);
const PASSED_THROUGH_RESULT = 1;

it('runs calls and maps errno failures', async (): Promise<void> => {
  expect(await calls.run(async (): Promise<number> => await Promise.resolve(PASSED_THROUGH_RESULT)))
    .toBe(PASSED_THROUGH_RESULT);
  await expect(calls.run(async (): Promise<never> => {
    await Promise.resolve();
    throw Object.assign(new Error('denied'), { code: 'EACCES' });
  })).rejects.toMatchObject({
    code: 'access',
    message: 'denied',
  });
});

it('uses default and explicit fallback codes for unknown failures', async (): Promise<void> => {
  await expect(calls.run(async (): Promise<never> => {
    await Promise.resolve();
    throw new Error('plain');
  })).rejects.toMatchObject({
    code: 'io',
    message: 'plain',
  });
  await expect(calls.run(async (): Promise<never> => {
    await Promise.resolve();
    throw new Error('plain');
  }, 'access')).rejects.toMatchObject({
    code: 'access',
    message: 'plain',
  });
});

it('creates missing files and returns metadata', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async ({
    root,
    runtime,
    sandbox,
  }): Promise<void> => {
    const full: string = path.join(root, 'created.txt');
    const stats: Stats = await creator.create(
      runtime,
      sandbox,
      full,
      'created.txt',
    );
    expect(stats.isFile()).toBe(true);
    expect((await runtime.fs.lstat(full)).isFile()).toBe(true);
  });
});

it('maps missing parent directories during target creation', async (): Promise<void> => {
  await fileMetadataSupport.withMetadataReader(async (fixture): Promise<void> => {
    const {
      root,
      runtime,
      sandbox,
    } = fixture;
    const full: string = path.join(
      root,
      'missing',
      'created.txt',
    );
    await expect(creator.create(
      runtime,
      sandbox,
      full,
      'missing/created.txt',
    ))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});
