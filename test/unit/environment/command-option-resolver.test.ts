import * as path from 'node:path';
import { expect, it } from 'vitest';
import { commandOptionSupport } from '@support/environment/command-option-support.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('resolves env vars and deduplicated env files', async (): Promise<void> => {
  await commandOptionSupport.withOptions(({
    options,
    outside,
    root,
  }): void => {
    expect(options.envVars(NO_VALUE)).toEqual({});
    expect(options.envVars({ alpha: 'x' })).toEqual({ alpha: 'x' });
    expect(options.envFiles(NO_VALUE, root)).toEqual([]);
    const absolute: string = path.join(outside, 'abs.env');
    expect(options.envFiles([
      'a.env',
      './a.env',
      absolute,
    ], root)).toEqual([
      { index: ZERO, path: path.join(root, 'a.env') },
      { index: TWO, path: absolute },
    ]);
  });
});

it('rejects invalid env-file option values', async (): Promise<void> => {
  await commandOptionSupport.withOptions(({ options, root }): void => {
    expect((): readonly unknown[] => options.envFiles('bad', root)).toThrow(
      /commandEnvFiles must be an array/u,
    );
    expect((): readonly unknown[] => options.envFiles([ONE], root)).toThrow(
      /commandEnvFiles entries must be non-empty strings/u,
    );
    expect((): readonly unknown[] => options.envFiles([''], root)).toThrow(
      /commandEnvFiles entries must be non-empty strings/u,
    );
    expect((): readonly unknown[] => options.envFiles(['alpha\0beta'], root)).toThrow(
      /commandEnvFiles entries must not contain NUL bytes/u,
    );
  });
});

it('rejects invalid command path option values', async (): Promise<void> => {
  await commandOptionSupport.withOptions(async ({ options, root }): Promise<void> => {
    await expect(options.commandPaths(
      'bad',
      root,
      TWO,
    )).rejects.toThrow(
      /commandPaths must be an array/u,
    );
    await expect(options.commandPaths(
      [ONE],
      root,
      TWO,
    )).rejects.toThrow(
      /commandPaths entries must be non-empty strings/u,
    );
    await expect(options.commandPaths(
      ['relative'],
      root,
      TWO,
    )).rejects.toThrow(
      /must be an absolute directory path/u,
    );
  });
});

it('resolves and deduplicates allowed command paths', async (): Promise<void> => {
  await commandOptionSupport.withOptions(async ({
    options,
    outside,
    root,
    runtime,
  }): Promise<void> => {
    const realOutside: string = await runtime.fs.realpath(outside);
    expect(await options.commandPaths(
      NO_VALUE,
      root,
      TWO,
    )).toEqual([]);
    expect(await options.commandPaths(
      [outside, outside],
      root,
      TWO,
    )).toEqual([realOutside]);
  });
});

it('allows ancestor command paths outside the project', async (): Promise<void> => {
  await commandOptionSupport.withOptions(async ({
    ancestor,
    options,
    root,
    runtime,
  }): Promise<void> => {
    const realAncestor: string = await runtime.fs.realpath(ancestor);
    expect(await options.commandPaths(
      [ancestor],
      root,
      TWO,
    )).toEqual([realAncestor]);
  });
});

it('rejects project root and inside command paths', async (): Promise<void> => {
  await commandOptionSupport.withOptions(async ({
    inside,
    options,
    root,
  }): Promise<void> => {
    await expect(options.commandPaths(
      [root],
      root,
      TWO,
    )).rejects.toMatchObject({
      code: 'invalid',
    });
    await expect(options.commandPaths(
      [inside],
      root,
      TWO,
    )).rejects.toThrow(
      /project root or inside/u,
    );
  });
});

it('rejects root, file, and missing command paths', async (): Promise<void> => {
  await commandOptionSupport.withOptions(async ({
    options,
    outside,
    outsideFile,
    root,
  }): Promise<void> => {
    await expect(options.commandPaths(
      ['/'],
      root,
      TWO,
    )).rejects.toThrow(/filesystem root/u);
    await expect(options.commandPaths(
      [outsideFile],
      root,
      TWO,
    )).rejects.toMatchObject({
      code: 'not-directory',
    });
    await expect(options.commandPaths(
      [path.join(outside, 'missing')],
      root,
      TWO,
    ))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});

it('rejects symlink loops during command path resolution', async (): Promise<void> => {
  await commandOptionSupport.withOptions(async (fixture): Promise<void> => {
    const {
      options,
      outside,
      root,
      runtime,
    } = fixture;
    const first: string = path.join(outside, 'loop-a');
    const second: string = path.join(outside, 'loop-b');
    await runtime.fs.symlink(second, first);
    await runtime.fs.symlink(first, second);
    await expect(options.commandPaths(
      [first],
      root,
      TWO,
    ))
      .rejects.toMatchObject({ code: 'access' });
  });
});

it('rejects raw stat failures during command path resolution', async (): Promise<void> => {
  await commandOptionSupport.withOptions(async ({
    outside,
    root,
    statFailingOptions,
  }): Promise<void> => {
    await expect(statFailingOptions.commandPaths(
      [outside],
      root,
      TWO,
    )).rejects.toMatchObject({
      code: 'access',
      message: 'stat failure',
    });
  });
});
