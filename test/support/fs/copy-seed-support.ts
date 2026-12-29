import { copySupport } from '@support/fs/copy-support.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Stats } from 'node:fs';

type CopyFixture = ReturnType<typeof copySupport.makeFixture>;

const fileWithStats = async (
  fixture: Ro<CopyFixture>,
  followLinks = false,
): Promise<{ readonly file: string; readonly stats: Stats }> => {
  const file: string = await fixture.write('file', 'x');

  const stats: Stats = followLinks
    ? await fixture.runtime.fs.stat(file)
    : await fixture.runtime.fs.lstat(file);
  return { file, stats };
};

const withSourceFixture = async (
  run: (fixture: Ro<CopyFixture>, source: string) => Promise<void> | void,
): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.write('source', 's');
    await run(fixture, source);
  });
};

/** Seed helpers for copy-operation fixtures. */
export const copySeedSupport = {
  fileWithStats,
  withSourceFixture,
};
