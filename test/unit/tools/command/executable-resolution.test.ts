import * as path from 'node:path';
import { expect, it } from 'vitest';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import { IsAborted } from '@/tools/command/is-aborted.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ProbeExecutable } from '@/tools/command/probe-executable.js';
import type { ResolvedExecutable } from '@/tools/command/resolved-executable.js';
import { ResolveExecutable } from '@/tools/command/resolve-executable.js';
import { ResolveWorkingDirectory } from '@/tools/command/resolve-working-directory.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const EXEC_MODE = 0o755;

const probeOf = (record: (command: string, directories: readonly string[]) => void): {
  readonly probe: (
    command: string,
    directories: readonly string[],
  ) => Promise<ResolvedExecutable>;
} => ({
  probe: async (
    command: string,
    directories: readonly string[],
  ): Promise<ResolvedExecutable> => {
    await Promise.resolve();
    record(command, directories);
    return { path: '/bin/tool', real: '/bin/tool' };
  },
});

it('probes executable candidates until a regular file is found', async (): Promise<void> => {
  await contextFixture.withContext(async ({ runtime }): Promise<void> => {
    const directory = await runtime.createTempRoot('fs-command-bin-');
    const emptyDirectory = await runtime.createTempRoot('fs-command-empty-');
    const target = path.join(directory, 'tool');
    await runtime.fs.mkdir(path.join(emptyDirectory, 'tool'));
    await runtime.fs.writeFile(target, '');
    await runtime.fs.chmod(target, EXEC_MODE);
    const probe = new ProbeExecutable(runtime);
    const found = await probe.probe(
      'tool',
      [emptyDirectory, directory],
      ZERO,
    );
    expect(found).toEqual({
      path: target,
      real: await runtime.fs.realpath(target),
    });
  });
});

it('rejects missing executables and empty probe directories', async (): Promise<void> => {
  await contextFixture.withContext(async ({ runtime }): Promise<void> => {
    const directory = await runtime.createTempRoot('fs-command-missing-');
    const probe = new ProbeExecutable(runtime);
    await expect(probe.probe(
      'missing',
      [directory],
      ZERO,
    )).rejects.toMatchObject({ code: 'not-found' });
    await expect(probe.probe(
      'tool',
      [],
      ZERO,
    )).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('resolves executables through command paths without PATH', async (): Promise<void> => {
  await contextFixture.withContext(async ({ runtime }): Promise<void> => {
    const seen: string[][] = [];
    const probe = probeOf((command, directories): void => {
      seen.push([command, ...directories]);
    });
    const resolver = new ResolveExecutable(runtime, probe);
    expect(await resolver.resolve('tool', ['/cmd'])).toMatchObject({ path: '/bin/tool' });
    expect(await resolver.resolve('tool')).toMatchObject({ real: '/bin/tool' });
    expect(seen).toEqual([['tool', '/cmd'], ['tool']]);
  }, { env: {} });
});

it('resolves executables through PATH entries and skips empties', async (): Promise<void> => {
  await contextFixture.withContext(async ({ runtime }): Promise<void> => {
    const seen: string[][] = [];
    const record = (command: string, directories: readonly string[]): void => {
      seen.push([command, ...directories]);
    };
    await new ResolveExecutable(runtime, probeOf(record)).resolve('tool', ['/cmd']);
    expect(seen).toEqual([[
      'tool',
      '/cmd',
      '/bin',
      '/usr/bin',
    ]]);
  }, { env: commandFixtures.env([['PATH', '/bin::/usr/bin']]) });
});

it('resolves and authorizes valid command directories', async (): Promise<void> => {
  await contextFixture.withContext(async (parts): Promise<void> => {
    const resolver = new ResolveWorkingDirectory(new IsAborted());
    const target = await resolver.resolve(parts.ctx, { command: 'tool' });
    expect(target.full).toBe(await parts.runtime.fs.realpath(parts.root));
    expect(parts.gate.requests).toHaveLength(ONE);
  });
});

it('rejects file cwd and aborted signals', async (): Promise<void> => {
  await contextFixture.withContext(async (parts): Promise<void> => {
    await parts.runtime.fs.writeFile(path.join(parts.root, 'file'), 'x');
    const resolver = new ResolveWorkingDirectory(new IsAborted());
    await expect(resolver.resolve(parts.ctx, {
      command: 'tool',
      cwd: 'file',
    })).rejects.toMatchObject({
      code: 'not-directory',
    });
  });
  const controller = new AbortController();
  controller.abort();
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const resolver = new ResolveWorkingDirectory(new IsAborted());
    await expect(resolver.resolve(ctx, { command: 'tool' })).rejects.toMatchObject({
      code: 'interrupted',
    });
  }, { signal: controller.signal });
});
