import { expect, it } from 'vitest';
import { FsError } from '@/core/support/errors/fs-error.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

it('creates a canonical sandbox for an existing root', async (): Promise<void> => {
  await sandboxSupport.withSandboxFactory(async ({ factory, root }): Promise<void> => {
    const sandbox = await factory.create(root);
    expect(sandbox.lexicalRoot).toBe(root);
    expect(sandbox.root).toBe(root);
    expect(sandbox.rootSep).toBe(`${root}/`);
  });
});

it('falls back to the lexical root when the path does not exist', async (): Promise<void> => {
  await sandboxSupport.withSandboxFactory(async ({ factory, root }): Promise<void> => {
    const missing = `${root}/missing`;
    const sandbox = await factory.create(missing);
    expect(sandbox.root).toBe(missing);
    expect(sandbox.lexicalRoot).toBe(missing);
  });
});

it('handles root slash and rejects empty roots', async (): Promise<void> => {
  await sandboxSupport.withSandboxFactory(async ({ factory }): Promise<void> => {
    const root = await factory.create('/');
    expect(root.root).toBe('/');
    expect(root.rootSep).toBe('/');
    await expect(factory.create('')).rejects.toBeInstanceOf(FsError);
  });
});
