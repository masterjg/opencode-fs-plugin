import { expect, it } from 'vitest';
import { BuildChildEnv } from '@/tools/command/build-child-env.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import { CreateAbortWatch } from '@/tools/command/create-abort-watch.js';
import { IsAborted } from '@/tools/command/is-aborted.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const TIMEOUT_MS = 1_000;

it('builds child environments with PATH and merged overlays', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const plan = {
      ctx,
      input: commandFixtures.cagedInput({
        commandPaths: ['/cmd'],
        envVars: commandFixtures.env([['CALL', 'call']]),
        fileEnvVars: commandFixtures.env([['FILE', 'file']]),
        tempDir: '/tmp/temp',
        timeoutMs: TIMEOUT_MS,
      }),
    };
    const expected = commandFixtures.env([
      ['CALL', 'call'],
      ['FILE', 'file'],
      ['PATH', '/cmd:/bin::/usr'],
      ['PLUGIN', 'plugin'],
      ['TMPDIR', '/tmp/temp'],
    ]);
    expect(new BuildChildEnv().build(plan)).toEqual(expected);
  }, {
    commandEnvVars: commandFixtures.env([['PLUGIN', 'plugin']]),
    env: commandFixtures.env([['PATH', '/bin::/usr']]),
  });
});

it('builds child environments without PATH entries', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const plan = {
      ctx,
      input: commandFixtures.cagedInput({
        commandPaths: [''],
        tempDir: '/tmp/only',
        timeoutMs: TIMEOUT_MS,
      }),
    };
    const expected = commandFixtures.env([
      ['PATH', ''],
      ['PLUGIN', 'plugin'],
      ['TMPDIR', '/tmp/only'],
    ]);
    expect(new BuildChildEnv().build(plan)).toEqual(expected);
  }, {
    commandEnvVars: commandFixtures.env([['PLUGIN', 'plugin']]),
    env: {},
  });
});

it('watches abort signals and removes listeners', async (): Promise<void> => {
  const controller = new AbortController();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    let aborts = ZERO;
    const watch = new CreateAbortWatch(new IsAborted()).watch(ctx, (): void => {
      aborts += ONE;
    });
    expect(watch.aborted()).toBe(false);
    controller.abort();
    expect(watch.aborted()).toBe(true);
    expect(aborts).toBe(ONE);
    watch.stop();
  }, { signal: controller.signal });
});

it('reports pre-aborted signals without firing callbacks', async (): Promise<void> => {
  const early = new AbortController();
  early.abort();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    let aborts = ZERO;
    const watch = new CreateAbortWatch(new IsAborted()).watch(ctx, (): void => {
      aborts += ONE;
    });
    expect(watch.aborted()).toBe(true);
    expect(aborts).toBe(ZERO);
    watch.stop();
  }, { signal: early.signal });
});
