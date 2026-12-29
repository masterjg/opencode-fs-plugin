import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { BufferSlicer as TailBufferSlicer } from '@/tools/text/read/tail/buffer-slicer.js';
import { Follower as TailFollower } from '@/tools/text/read/tail/follower.js';
import { tailFollowSupport } from '@support/tools/text/tail-follow-support.js';
import { TailTool } from '@/tools/text/read/tail-tool.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';

const EMPTY_FILE_SIZE = 0;
const FOUR_BYTES = 4;
const SHRINK_BYTE_COUNT = 3;
const SINGLE_LINE_COUNT = 1;
const TRAILING_BYTE_COUNT = 2;

it('follows existing files until the deadline', async (): Promise<void> => {
  const outcome = await tailFollowSupport.run({
    lines: SINGLE_LINE_COUNT,
    now: tailFollowSupport.lateClock(),
    path: 'log.txt',
    write: 'one\ntwo\n',
  });
  expect(textToolSupport.text(outcome.result)).toBe('two\n');
  expect(outcome.result.metadata).toEqual({ paths: ['log.txt'] });
});

it('follows missing files through create-target resolution', async (): Promise<void> => {
  const outcome = await tailFollowSupport.run({
    now: tailFollowSupport.lateClock(),
    path: 'missing.txt',
  });
  expect(textToolSupport.text(outcome.result)).toBe('');
  expect(outcome.active.permission.requests).toHaveLength(CollectionSizes.single);
});

it('appends grown data and stops at the byte cap', async (): Promise<void> => {
  const outcome = await tailFollowSupport.run({
    bytes: TRAILING_BYTE_COUNT,
    fsOverrides: tailFollowSupport.readFile('ab'),
    maxBytes: FOUR_BYTES,
    path: 'data.txt',
    write: 'abcdef',
  });
  expect(textToolSupport.text(outcome.result)).toBe('abcdef');
});

it('resets the offset when the file shrinks', async (): Promise<void> => {
  const outcome = await tailFollowSupport.run({
    bytes: SHRINK_BYTE_COUNT,
    fsOverrides: tailFollowSupport.statSize(SHRINK_BYTE_COUNT),
    maxBytes: SHRINK_BYTE_COUNT,
    path: 'shrink.txt',
    write: 'abcde',
  });
  expect(textToolSupport.text(outcome.result)).toBe('cdeabc');
});

it('stops when the abort signal fires during a poll', async (): Promise<void> => {
  const controller = new AbortController();
  const outcome = await tailFollowSupport.run({
    bytes: TRAILING_BYTE_COUNT,
    fsOverrides: tailFollowSupport.abortOnStat(controller, EMPTY_FILE_SIZE),
    path: 'abort.txt',
    signal: controller.signal,
    write: 'abc',
  });
  expect(textToolSupport.text(outcome.result)).toBe('bc');
});

it('honors follow headers and early aborts', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('log.txt', 'abc');
    const resolved = await fixture.sandbox.resolveFollow('log.txt');
    const target = {
      full: resolved.full,
      requested: 'log.txt',
      target: resolved,
    };
    const controller = new AbortController();
    controller.abort();
    const follower = new TailFollower(new TailBufferSlicer());
    const ctx = runContextSupport.create({
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
      signal: controller.signal,
    });
    const verbose = await follower.output(ctx, target, {
      count: SINGLE_LINE_COUNT,
      input: { verbose: true },
    });
    expect(verbose.map((part: Buf): string => part.toString('utf8')))
      .toEqual(['==> log.txt <==\n', '']);
    const quiet = await follower.output(ctx, target, {
      count: SINGLE_LINE_COUNT,
      input: { quiet: true, verbose: true },
    });
    expect(quiet.map((part: Buf): string => part.toString('utf8'))).toEqual(['']);
  });
});

it('rejects follow without exactly one target', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a');
    await fixture.write('b.txt', 'b');
    const tool = new TailTool();
    await textToolSupport.rejects(
      tool,
      fixture,
      { follow: true, paths: [] },
    );
    await textToolSupport.rejects(
      tool,
      fixture,
      { follow: true, paths: ['a.txt', 'b.txt'] },
    );
  });
});
