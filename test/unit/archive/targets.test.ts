import * as path from 'node:path';
import { expect, it } from 'vitest';
import { RootResolver as ArchiveExtractionRootResolver } from '@/core/archive/extraction/root-resolver.js';
import { fixtureSupport as archiveFixtureSupport } from '@support/tools/archive/fixture-support.js';
import { TargetModeResolver as ArchiveTargetModeResolver } from '@/core/archive/extraction/target-mode-resolver.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import { RuntimeArchiveFileReader } from '@/core/archive/members/runtime-archive-file-reader.js';
import { ArchiveTargetPlanner as SafeArchiveTargetPlanner } from '@/core/archive/safe/archive-target-planner.js';
import { SandboxArchiveRequestResolver } from '@/core/archive/extraction/sandbox-archive-request-resolver.js';
import { SandboxArchiveTargetResolver } from '@/core/archive/extraction/sandbox-archive-target-resolver.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';

it('resolves normal archive targets and rejects type conflicts', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const resolver = new SandboxArchiveTargetResolver();
    const normal = await resolver.resolve(
      fixture.sandbox,
      fixture.root,
      'new.txt',
      'file',
    );
    expect(normal.full).toBe(path.join(fixture.root, 'new.txt'));
    await fixture.write('exists.txt', 'x');
    await expect(resolver.resolve(
      fixture.sandbox,
      fixture.root,
      'exists.txt',
      'symlink',
    )).rejects.toMatchObject({ code: 'archive' });
    await fixture.link('link', 'exists.txt');
    await expect(resolver.resolve(
      fixture.sandbox,
      fixture.root,
      'link',
      'file',
    )).rejects.toMatchObject({ code: 'archive' });
  });
});

it('rejects resolved targets outside the sandbox root', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const resolver = new SandboxArchiveTargetResolver();
    const escapeTarget: ResolvedTarget = {
      full: path.join(fixture.root, 'missing.txt'),
      outside: false,
      realAncestor: fixture.root,
      requested: 'missing.txt',
    };
    const proxy = sandboxOverrideSupport.override(fixture.sandbox, {
      resolveForCreate: async (): Promise<ResolvedTarget> => await Promise.resolve(escapeTarget),
    });
    const attempt = resolver.resolve(
      proxy,
      '/unrelated',
      'missing.txt',
      'file',
    );
    await expect(attempt).rejects.toMatchObject({ code: 'archive' });
    await expect(attempt).rejects.toThrow('escapes');
  });
});

it('rejects aborted target planning', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const planner = new SafeArchiveTargetPlanner();
    const abortedCtx = runContextSupport.aborted(fixture);
    await expect(planner.plan(
      abortedCtx,
      fixture.root,
      'x',
      'file',
    ))
      .rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('plans symlink targets and rejects unsafe link targets', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const planner = new SafeArchiveTargetPlanner();
    const symlink = await planner.plan(
      fixture.ctx,
      fixture.root,
      'sym',
      'symlink',
      'ok',
    );
    expect(symlink.full).toBe(path.join(fixture.root, 'sym'));
    await expect(planner.plan(
      fixture.ctx,
      fixture.root,
      'bad',
      'symlink',
      '../x',
    )).rejects.toMatchObject({ code: 'archive' });
  });
});

it('plans plain file targets ignoring link targets', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const planner = new SafeArchiveTargetPlanner();
    const target = await planner.plan(
      fixture.ctx,
      fixture.root,
      'plain',
      'file',
      'ignored',
    );
    expect(target.full).toBe(path.join(fixture.root, 'plain'));
  });
});

it('resolves archive requests and enforces aborts', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha');
    const abortedCtx = runContextSupport.aborted(fixture);
    const requests = new SandboxArchiveRequestResolver();
    await expect(requests.resolve(abortedCtx, 'a.txt'))
      .rejects.toMatchObject({ code: 'interrupted' });
    const request = await requests.resolve(fixture.ctx, 'a.txt');
    expect(request.stats.isFile()).toBe(true);
  });
});

it('resolves target modes for create, list, and extract', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha');
    const modes = new ArchiveTargetModeResolver();
    const created = await modes.resolve(fixture.ctx, { archive: 'new.bin', mode: 'create' });
    expect(created.full).toBe(path.join(fixture.root, 'new.bin'));
    const listed = await modes.resolve(fixture.ctx, { archive: 'a.txt', mode: 'list' });
    expect(listed.full).toBe(path.join(fixture.root, 'a.txt'));
    await modes.resolve(fixture.ctx, { archive: 'a.txt', mode: 'extract' });
  });
});

it('reads archive files and reports missing files', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'alpha');
    const reader = new RuntimeArchiveFileReader();
    expect((await reader.read(fixture.ctx, path.join(fixture.root, 'a.txt'))).toString())
      .toBe('alpha');
    await expect(reader.read(fixture.ctx, path.join(fixture.root, 'missing.bin')))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});

it('resolves extraction roots with and without subdirectories', async (): Promise<void> => {
  await archiveFixtureSupport.withArchiveFixture(async (fixture): Promise<void> => {
    const roots = new ArchiveExtractionRootResolver();
    expect((await roots.resolve(fixture.ctx)).full).toBe(fixture.sandbox.root);
    await fixture.mkdir('sub');
    const subTarget = await roots.resolve(fixture.ctx, 'sub');
    expect(subTarget.full).toBe(path.join(fixture.root, 'sub'));
  });
});
