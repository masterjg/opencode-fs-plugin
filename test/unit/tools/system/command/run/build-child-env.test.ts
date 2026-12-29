import { expect, it } from 'vitest';
import { ChildEnv as BuildChildEnv } from '@/tools/system/command/build/child-env.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { CreateAbortWatch } from '@/tools/system/command/guards/create-abort-watch.js';
import { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const TIMEOUT_MS = 1_000;

it('builds child environments with PATH and merged overlays', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const input = commandFixtures.cagedInput({
      commandPaths: ['/cmd'],
      envVars: commandFixtures.env([['CALL', 'call']]),
      fileEnvVars: commandFixtures.env([['FILE', 'file']]),
      tempDir: '/tmp/temp',
      timeoutMs: TIMEOUT_MS,
    });
    const actual = new BuildChildEnv().build({ ctx, input });
    expect(actual).toEqual(commandFixtures.env([
      ['CALL', 'call'],
      ['FILE', 'file'],
      ['PATH', '/cmd:/bin::/usr'],
      ['PLUGIN', 'plugin'],
      ['TMPDIR', '/tmp/temp'],
    ]));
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
    let callbacks = ZERO;
    const watch = new CreateAbortWatch(new IsAborted()).watch(ctx, (): void => {
      callbacks += ONE;
    });
    expect(callbacks).toBe(ZERO);
    expect(watch.aborted()).toBe(true);
    watch.stop();
    await Promise.resolve();
  }, { signal: early.signal });
});
