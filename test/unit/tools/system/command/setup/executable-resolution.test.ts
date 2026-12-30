import * as path from 'node:path';
import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import { ProbeExecutable } from '@/tools/system/command/execution/probe-executable.js';
import { Executable as ResolveExecutable } from '@/tools/system/command/resolve/executable.js';
import { WorkingDirectory as ResolveWorkingDirectory } from '@/tools/system/command/resolve/working-directory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';

const EXEC_MODE = 0o755;

const PROBE_RUN_NUMBER = 0;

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
      PROBE_RUN_NUMBER,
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
      PROBE_RUN_NUMBER,
    )).rejects.toMatchObject({ code: 'not-found' });
    await expect(probe.probe(
      'tool',
      [],
      PROBE_RUN_NUMBER,
    )).rejects.toMatchObject({ code: 'not-found' });
  });
});

/**
 * Writes the executable.
 *
 * @param dir The dir input.
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const writeExecutable = async (
  dir: string,
  runtime: Ro<TestRuntime>,
): Promise<string> => {
  const target: string = path.join(dir, 'tool');
  await runtime.fs.writeFile(target, '');
  await runtime.fs.chmod(target, EXEC_MODE);
  return target;
};

it('resolves executables through command paths without PATH', async (): Promise<void> => {
  await contextFixture.withContext(async (parts): Promise<void> => {
    const directory = await parts.runtime.createTempRoot('fs-command-bin-');
    const target = await writeExecutable(directory, parts.runtime);
    const resolver = new ResolveExecutable(parts.runtime, new ProbeExecutable(parts.runtime));
    expect(await resolver.resolve('tool', [directory])).toMatchObject({ path: target });
    await expect(resolver.resolve('tool')).rejects.toMatchObject({ code: 'not-found' });
  }, { env: {} });
});

it('resolves executables through PATH entries and skips empties', async (): Promise<void> => {
  const binDir = path.dirname(process.execPath);
  const command = path.basename(process.execPath);
  await contextFixture.withContext(async ({ runtime }): Promise<void> => {
    const resolver = new ResolveExecutable(runtime, new ProbeExecutable(runtime));
    expect(await resolver.resolve(command)).toMatchObject({ path: path.join(binDir, command) });
  }, { env: Object.fromEntries([['PATH', `::${binDir}`]]) });
});

it('resolves and authorizes valid command directories', async (): Promise<void> => {
  await contextFixture.withContext(async (parts): Promise<void> => {
    const resolver = new ResolveWorkingDirectory(new IsAborted());
    const target = await resolver.resolve(parts.ctx, { command: 'tool' });
    expect(target.full).toBe(await parts.runtime.fs.realpath(parts.root));
    expect(parts.gate.requests).toHaveLength(CollectionSizes.single);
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
