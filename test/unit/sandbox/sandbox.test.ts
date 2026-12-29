import * as path from 'node:path';
import { expect, it } from 'vitest';
import { support as sandboxSupport } from '@support/sandbox/support.js';

it('resolves create and parent targets inside the sandbox', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async ({ root, sandbox }): Promise<void> => {
    const nested = await sandbox.resolveForCreate('a/b/c/d');
    expect(nested.full).toBe(`${root}/a/b/c/d`);
    expect(nested.outside).toBe(false);
    const atRoot = await sandbox.resolveForCreate('.');
    expect(atRoot.full).toBe(root);
    expect(atRoot.outside).toBe(false);
    const deepParent = await sandbox.resolveParent('a/b/c');
    expect(deepParent.full).toBe(`${root}/a/b`);
    expect(deepParent.outside).toBe(false);
    const topParent = await sandbox.resolveParent('newfile');
    expect(topParent.full).toBe(root);
  });
});

it('checks containment, boundaries, and resources', async (): Promise<void> => {
  await sandboxSupport.withSandboxOutside(({
    outsideDir,
    root,
    sandbox,
  }): void => {
    expect(sandbox.isWithin(root)).toBe(true);
    expect(sandbox.isWithin(`${root}/child`)).toBe(true);
    expect(sandbox.isWithin(outsideDir)).toBe(false);
    expect(sandbox.boundaryFor(`${root}/file`, 'file')).toBe(root);
    expect(sandbox.boundaryFor(root, 'directory')).toBe(root);
    expect(sandbox.resource(root)).toBe('.');
    expect(sandbox.resource(`${root}/a/b`)).toBe('a/b');
  });
});

it('resolves lexical and symlink escapes as outside targets', async (): Promise<void> => {
  await sandboxSupport.withSandboxOutside(async ({
    link,
    outsideDir,
    sandbox,
  }): Promise<void> => {
    await link('somedir', outsideDir);
    const lexical = await sandbox.resolveForCreate(`../${path.basename(outsideDir)}/new`);
    expect(lexical.outside).toBe(true);
    const viaLink = await sandbox.resolveForCreate('somedir/new');
    expect(viaLink.outside).toBe(true);
    expect(viaLink.full).toBe(`${outsideDir}/new`);
    const existing = await sandbox.resolveExisting('somedir/outside.txt');
    expect(existing.outside).toBe(true);
    expect(existing.realAncestor).toBe(outsideDir);
  });
});

it('does not follow final links for existing targets but follows for follow targets', async (): Promise<void> => {
  await sandboxSupport.withSandboxOutside(async ({
    link,
    outsideFile,
    sandbox,
  }): Promise<void> => {
    const linkPath: string = await link('filelink', outsideFile);

    const existing = await sandbox.resolveExisting('filelink');
    expect(existing.full).toBe(linkPath);
    expect(existing.outside).toBe(false);
    const followed = await sandbox.resolveFollow('filelink');
    expect(followed.full).toBe(outsideFile);
    expect(followed.outside).toBe(true);
  });
});

it('rejects broken links on follow while reporting dangling links as existing', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const linkPath: string = await fixture.link('broken', `${fixture.root}/missing`);
    expect(await fixture.sandbox.exists(linkPath)).toBe(true);
    await expect(fixture.sandbox.resolveFollow('broken')).rejects.toMatchObject({ code: 'not-found' });
  });
});

it('resolves write targets through symlinks and missing ancestors', async (): Promise<void> => {
  await sandboxSupport.withSandboxOutside(async ({
    link,
    root,
    sandbox,
    write,
  }): Promise<void> => {
    const plain: string = await write('plain.txt', 'plain');
    await link('link', 'plain.txt');
    expect((await sandbox.resolveForWrite('plain.txt')).full).toBe(plain);
    expect((await sandbox.resolveForWrite('new.txt')).full).toBe(`${root}/new.txt`);
    const linked = await sandbox.resolveForWrite('link');
    expect(linked.full).toBe(plain);
    expect(linked.requested).toBe('link');
  });
});

it('follows write symlinks to outside files and missing referents', async (): Promise<void> => {
  await sandboxSupport.withSandboxOutside(async ({
    link,
    outsideFile,
    root,
    sandbox,
  }): Promise<void> => {
    await link('outlink', outsideFile);
    await link('tolink', 'missing.txt');
    const outside = await sandbox.resolveForWrite('outlink');
    expect(outside.full).toBe(outsideFile);
    expect(outside.outside).toBe(true);
    const missing = await sandbox.resolveForWrite('tolink');
    expect(missing.full).toBe(`${root}/missing.txt`);
    expect(missing.requested).toBe('tolink');
  });
});

it('rejects symlink cycles during write resolution', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async ({ link, sandbox }): Promise<void> => {
    await link('a', 'b');
    await link('b', 'a');
    await link('loop', 'loop');
    await expect(sandbox.resolveForWrite('a')).rejects.toMatchObject({ code: 'io' });
    await expect(sandbox.resolveForWrite('loop/inner')).rejects.toMatchObject({ code: 'access' });
  });
});
