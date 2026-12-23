import * as path from 'node:path';
import * as support from './archive-security-support-api.js';
import {
  magic0,
  magic6,
  magic8,
} from '../magic-numbers.js';
import { arTool } from '../../src/tools/ar.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import { runGated } from '../gated.js';

type CpioCheck = Readonly<{
  archive: string;
  content: string;
  listText: string;
  member: string;
}>;

/**
 * Lists and extracts a cpio fixture, asserting its contents.
 *
 * @param fixture - Archive fixture.
 * @param check - Expected archive details.
 * @returns Resolves once assertions pass.
 */
export const checkCpio = async (
  { root, sb }: DeepReadonly<Pick<support.Fixture, 'root' | 'sb'>>,
  check: CpioCheck,
): Promise<void> => {
  const list = await runGated(
    cpioTool,
    { archive: check.archive, mode: 'list' },
    sb,
  );
  expect(list.error).toBeUndefined();
  expect(list.result?.stdout.toString()).toBe(check.listText);
  await support.run(
    cpioTool,
    {
      archive: check.archive,
      directory: 'out',
      mode: 'extract',
    },
    sb,
  );
  await support.file(path.join(root, `out/${check.member}`), check.content);
};

/**
 * Computes a newc header field byte offset.
 *
 * @param fieldIndex - Field index.
 * @returns The byte offset.
 */
export const cpioOffset = (fieldIndex: number): number => {
  const base: number = magic6;
  const width: number = magic8;
  const product: number = fieldIndex * width;
  return base + product;
};

/** Tests rejecting ar member sizes that do not advance the offset. */
export const arSizeTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  const headers: readonly (readonly [string, string])[] = [
    ['negative.a', support.arHeader('a', '-60')],
    ['blank-size.a', support.arHeader('a', '')],
    ['bad-mode.a', support.arHeader(
      'a',
      '0',
      { mode: '99999999' },
    )],
  ];
  await eachSequential(headers, async ([archive, header]): Promise<void> => {
    await support.writeArchive(
      root,
      archive,
      Buffer.from(['!<arch>\n', header].join(''), 'ascii'),
    );
    await support.run(
      arTool,
      { archive, mode: 'list' },
      sb,
      'archive',
    );
  });
};

/** Tests static legacy-octal old-padding newc archives. */
export const legacyFixtureTest = async (fixture: DeepReadonly<support.Fixture>): Promise<void> => {
  const { root, sb } = fixture;
  await support.writeArchive(
    root,
    'legacy.cpio',
    support.LEGACY_OCTAL_CPIO,
  );
  await checkCpio(
    { root, sb },
    {
      archive: 'legacy.cpio',
      content: 'old\n',
      listText: 'legacy.txt\n',
      member: 'legacy.txt',
    },
  );
  await support.writeArchive(
    root,
    'empty-legacy.cpio',
    support.LEGACY_EMPTY_CPIO,
  );
  const empty = await runGated(
    cpioTool,
    { archive: 'empty-legacy.cpio', mode: 'list' },
    sb,
  );
  expect(empty.error).toBeUndefined();
  expect(empty.result?.stdout.toString()).toBe('\n');
  expect(empty.result?.metadata).toMatchObject({ members: magic0 });
};
