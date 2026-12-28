import * as path from 'node:path';
import { expect, it } from 'vitest';
import { ApproveDeniedPaths } from '@/tools/command/approve-denied-paths.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import { ExistingBoundary } from '@/tools/command/existing-boundary.js';
import type { ExistingBoundaryResolving } from '@/tools/command/existing-boundary-resolving.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ResolvedTarget } from '@/core/sandbox/resolved-target.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';
import { TWO } from '@/core/support/numbers/two.js';
import { UnapprovedPaths } from '@/tools/command/unapproved-paths.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const targetOf = (full: string, requested: string): ResolvedTarget => ({
  full,
  outside: false,
  realAncestor: full,
  requested,
});

const boundaryStub = (
  dir: string,
  file: string,
  absent: string,
): ExistingBoundaryResolving => ({
  resolve: async (ctx, candidate): Promise<ResolvedTarget | undefined> => {
    await Promise.resolve();
    expect(ctx).toBeDefined();
    if (candidate === 'dir') {
      return targetOf(dir, 'dir');
    }
    if (candidate === 'file') {
      return targetOf(file, 'file');
    }
    if (candidate === 'stat-fail') {
      return targetOf(absent, 'stat-fail');
    }
    return NO_VALUE;
  },
});

it('finds existing non-root ancestors for denied paths', async (): Promise<void> => {
  await contextFixture.withContext(async (fixture): Promise<void> => {
    const {
      ctx,
      root,
      runtime,
    } = fixture;
    const file: string = path.join(root, 'file');
    await runtime.fs.writeFile(file, 'x');
    const boundary = new ExistingBoundary();
    const found = await boundary.resolve(ctx, file);
    expect(found?.full).toBe(await runtime.fs.realpath(file));
    const missing = await boundary.resolve(ctx, path.join(
      root,
      'missing',
      'deep',
    ));
    expect(missing?.full).toBe(await runtime.fs.realpath(root));
  });
});

it('stops ancestor search at the filesystem root', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const overridden = sandboxOverrideSupport.override(ctx.sandbox, {
      resolveExisting: async (target: string): Promise<ResolvedTarget> => {
        await Promise.resolve();
        if (target === '/') {
          return targetOf('/', '/');
        }
        throw new Error('missing');
      },
    });
    const boundary = new ExistingBoundary();
    expect(await boundary.resolve({ ...ctx, sandbox: overridden }, '/missing/path')).toBeUndefined();
  });
});

it('approves directory and file boundaries while skipping failures', async (): Promise<void> => {
  await contextFixture.withContext(async (parts): Promise<void> => {
    const dir: string = path.join(parts.root, 'dir');
    const file: string = path.join(parts.root, 'file');
    await parts.runtime.fs.mkdir(dir);
    await parts.runtime.fs.writeFile(file, 'x');
    const boundaries = boundaryStub(
      dir,
      file,
      path.join(parts.root, 'absent'),
    );
    const network = commandFixtures.approvals();
    const approved = await new ApproveDeniedPaths(boundaries).approve(parts.ctx, network, [
      'dir',
      'file',
      'stat-fail',
      'missing',
    ]);
    expect(approved).toEqual([
      { full: await parts.runtime.fs.realpath(dir) },
      { full: await parts.runtime.fs.realpath(parts.root) },
    ]);
    expect(parts.gate.requests).toHaveLength(TWO);
  });
});

it('skips boundaries that are already approved', async (): Promise<void> => {
  await contextFixture.withContext(async ({
    ctx,
    gate,
    root,
    runtime,
  }): Promise<void> => {
    const file: string = path.join(root, 'file');
    await runtime.fs.writeFile(file, 'x');
    const boundaries = boundaryStub(
      '',
      file,
      '',
    );
    const existing = commandFixtures.approvals([{ full: await runtime.fs.realpath(root) }]);
    expect(await new ApproveDeniedPaths(boundaries).approve(
      ctx,
      existing,
      ['file'],
    )).toEqual([]);
    expect(gate.requests).toHaveLength(ZERO);
  });
});

it('filters out already approved external paths', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const finder = new UnapprovedPaths({
      discover: (): string[] => ['/a', '/b'],
    });
    const network = commandFixtures.approvals([{ full: '/a' }]);
    expect(finder.find(
      ctx,
      network,
      commandFixtures.outcome(),
    )).toEqual(['/b']);
    expect(network.approved).toEqual([{ full: '/a' }]);
  });
});

it('passes violation lists to external path discovery', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const seen: (readonly unknown[])[] = [];
    const finder = new UnapprovedPaths({
      discover: (innerCtx, outcome): string[] => {
        expect(innerCtx).toBe(ctx);
        seen.push(outcome.violations);
        return [];
      },
    });
    const result = commandFixtures.outcome({
      violations: [commandFixtures.violation()],
    });
    expect(finder.find(
      ctx,
      commandFixtures.approvals(),
      result,
    )).toEqual([]);
    expect(seen).toHaveLength(ONE);
  });
});
