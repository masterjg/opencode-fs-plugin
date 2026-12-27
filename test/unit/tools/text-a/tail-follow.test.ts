import { expect, it } from 'vitest';
import type { Buf } from '@/core/support/readonly/buf.js';
import { ONE } from '@/core/support/numbers/one.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { TailBufferSlicer } from '@/tools/tail/tail-follow-buffer.js';
import { TailFollower } from '@/tools/tail/follow-tail.js';
import { TailTool } from '@/tools/tail-tool.js';
import { textToolSupport } from '@support/tools/text-a/text-tool-support.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const INTERVAL_MS = 50;
const TIMEOUT_MS = 100;
const FOUR_BYTES = 4;
const LATE_NOW = 1000;

const lateClock = (): () => number => {
  let calls: number = ZERO;
  return (): number => {
    calls += ONE;
    return calls > TWO ? LATE_NOW : ZERO;
  };
};

it('follows existing files until the deadline', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('log.txt', 'one\ntwo\n');
    const runtime = textToolSupport.runtimeWith(fixture.runtime, { now: lateClock() });
    const active = textToolSupport.contextWith(fixture, { runtime });
    const result = await textToolSupport.invoke(new TailTool(), active, {
      follow: true,
      intervalMs: INTERVAL_MS,
      lines: ONE,
      paths: ['log.txt'],
      timeoutMs: TIMEOUT_MS,
    });
    expect(textToolSupport.text(result)).toBe('two\n');
    expect(result.metadata).toEqual({ paths: ['log.txt'] });
  });
});

it('follows missing files through create-target resolution', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const runtime = textToolSupport.runtimeWith(fixture.runtime, { now: lateClock() });
    const active = textToolSupport.contextWith(fixture, { runtime });
    const result = await textToolSupport.invoke(new TailTool(), active, {
      follow: true,
      intervalMs: INTERVAL_MS,
      paths: ['missing.txt'],
      timeoutMs: TIMEOUT_MS,
    });
    expect(textToolSupport.text(result)).toBe('');
    expect(active.permission.requests).toHaveLength(ONE);
  });
});

it('appends grown data and stops at the byte cap', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'abcdef');
    const base = runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
      readFile: async (): Promise<Buffer> => {
        await Promise.resolve();
        return Buffer.from('ab');
      },
    });
    const runtime = textToolSupport.runtimeWith(base, { now: (): number => ZERO });
    const active = textToolSupport.contextWith(fixture, { runtime });
    const result = await textToolSupport.invoke(new TailTool(), active, {
      bytes: TWO,
      follow: true,
      intervalMs: INTERVAL_MS,
      maxBytes: FOUR_BYTES,
      paths: ['data.txt'],
      timeoutMs: TIMEOUT_MS,
    });
    expect(textToolSupport.text(result)).toBe('abcdef');
  });
});

it('resets the offset when the file shrinks', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('shrink.txt', 'abcde');
    const base = runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
      stat: async (): Promise<{ readonly size: number }> => {
        await Promise.resolve();
        return { size: THREE };
      },
    });
    const runtime = textToolSupport.runtimeWith(base, { now: (): number => ZERO });
    const active = textToolSupport.contextWith(fixture, { runtime });
    const result = await textToolSupport.invoke(new TailTool(), active, {
      bytes: THREE,
      follow: true,
      intervalMs: INTERVAL_MS,
      maxBytes: THREE,
      paths: ['shrink.txt'],
      timeoutMs: TIMEOUT_MS,
    });
    expect(textToolSupport.text(result)).toBe('cdeabc');
  });
});

it('stops when the abort signal fires during a poll', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('abort.txt', 'abc');
    const controller = new AbortController();
    const base = runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
      stat: async (): Promise<{ readonly size: number }> => {
        await Promise.resolve();
        controller.abort();
        return { size: ZERO };
      },
    });
    const runtime = textToolSupport.runtimeWith(base, { now: (): number => ZERO });
    const active = textToolSupport.contextWith(fixture, {
      runtime,
      signal: controller.signal,
    });
    const result = await textToolSupport.invoke(new TailTool(), active, {
      bytes: TWO,
      follow: true,
      intervalMs: INTERVAL_MS,
      paths: ['abort.txt'],
      timeoutMs: TIMEOUT_MS,
    });
    expect(textToolSupport.text(result)).toBe('bc');
  });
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
      count: ONE,
      input: { verbose: true },
    });
    expect(verbose.map((part: Buf): string => part.toString('utf8')))
      .toEqual(['==> log.txt <==\n', '']);
    const quiet = await follower.output(ctx, target, {
      count: ONE,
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
    await expect(textToolSupport.invoke(
      tool,
      fixture,
      { follow: true, paths: [] },
    ))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.invoke(tool, fixture, {
      follow: true,
      paths: ['a.txt', 'b.txt'],
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});
