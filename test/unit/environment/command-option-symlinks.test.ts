import * as path from 'node:path';
import { expect, it } from 'vitest';
import { commandOptionSupport } from '@support/environment/command-option-support.js';

const COMMAND_PATH_CONCURRENCY = 2;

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
      COMMAND_PATH_CONCURRENCY,
    ))
      .rejects.toMatchObject({ code: 'access' });
  });
});

