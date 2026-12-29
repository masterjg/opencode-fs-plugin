import * as path from 'node:path';
import { expect, it } from 'vitest';
import { FsError } from '@/core/support/errors/fs-error.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

it('rejects root and invalid target paths', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async ({ root, sandbox }): Promise<void> => {
    await expect(sandbox.resolveExisting('.')).rejects.toMatchObject({ code: 'outside' });
    const allowed = await sandbox.resolveExisting('.', { allowRoot: true });
    expect(allowed).toMatchObject({ full: root, outside: true });
    await expect(sandbox.resolveExisting('')).rejects.toMatchObject({ code: 'empty' });
    await expect(sandbox.resolveForCreate('')).rejects.toMatchObject({ code: 'empty' });
    await expect(sandbox.resolveForCreate('a\0b')).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('maps missing, loop, and parent failures to stable error codes', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async ({
    link,
    root,
    sandbox,
  }): Promise<void> => {
    await link('loop', 'loop');
    await link('dangling', `${root}/missing`);
    await expect(sandbox.resolveExisting('missing')).rejects.toMatchObject({ code: 'not-found' });
    await expect(sandbox.resolveFollow('missing')).rejects.toMatchObject({ code: 'not-found' });
    await expect(sandbox.resolveExisting('loop/inner')).rejects.toMatchObject({ code: 'access' });
    await expect(sandbox.resolveFollow('loop/inner')).rejects.toMatchObject({ code: 'access' });
    await expect(sandbox.resolveParent('dangling/x')).rejects.toMatchObject({ code: 'not-found' });
    await expect(sandbox.resolveForCreate('loop/sub/x')).rejects.toMatchObject({ code: 'access' });
    const rootParent = await sandbox.resolveParent('/');
    expect(rootParent.full).toBe('/');
    expect(rootParent.outside).toBe(true);
  });
});

it('reads metadata and lists directory entries with labels', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async ({
    link,
    root,
    sandbox,
    write,
  }): Promise<void> => {
    const file: string = await write('a.txt', 'hello');
    expect((await sandbox.lstat(file)).isFile()).toBe(true);
    expect((await sandbox.stat(file)).size).toBe('hello'.length);
    expect(sandboxSupport.entryNames(await sandbox.readdir(root))).toContain('a.txt');
    expect(await sandbox.exists(file)).toBe(true);
    expect(await sandbox.exists(`${root}/missing`)).toBe(false);
    await expect(sandbox.lstat(`${root}/missing`, 'custom')).rejects.toMatchObject({
      code: 'not-found',
      message: 'Not found: "custom"',
    });
    await expect(sandbox.stat(`${root}/missing`)).rejects.toMatchObject({ code: 'not-found' });
    await expect(sandbox.readdir(file)).rejects.toMatchObject({ code: 'not-found' });
    await link('loop', 'loop');
    await expect(sandbox.exists(`${root}/loop/inner`)).rejects.toMatchObject({ code: 'access' });
  });
});

it('blocks unsafe delete targets', async (): Promise<void> => {
  await sandboxSupport.withSandbox(({ root, sandbox }): void => {
    expect((): void => sandbox.assertSafeToDelete(root)).toThrow(FsError);
    expect((): void => sandbox.assertSafeToDelete(path.dirname(root))).toThrow();
    expect((): void => sandbox.assertSafeToDelete('/')).toThrow(/ancestor/u);
    expect((): void => sandbox.assertSafeToDelete('/etc')).toThrow(/refusing/u);
    expect((): void => sandbox.assertSafeToDelete(`${root}/ok`)).not.toThrow();
  });
});
