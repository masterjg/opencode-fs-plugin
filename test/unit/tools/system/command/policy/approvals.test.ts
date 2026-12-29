import * as path from 'node:path';
import { expect, it } from 'vitest';
import { ApproveDeniedPaths } from '@/tools/system/command/approval/approve-denied-paths.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { DiscoverExternalPaths } from '@/tools/system/command/approval/discover-external-paths.js';
import type { ExecOutcome } from '@/tools/system/command/execution/exec-outcome.js';
import { ExistingBoundary } from '@/tools/system/command/surface/existing-boundary.js';
import type { ExistingBoundaryResolving } from '@/tools/system/command/surface/existing-boundary-resolving.js';
import type { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';
import { UnapprovedPaths } from '@/tools/system/command/approval/unapproved-paths.js';

const APPROVAL_REQUEST_COUNT = 2;

const findUnapproved = (
  ctx: Ro<RunContext>,
  network: Ro<NetworkApprovals>,
  outcome: Ro<ExecOutcome>,
): string[] => new UnapprovedPaths(new DiscoverExternalPaths()).find(
  ctx,
  network,
  outcome,
);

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
    expect(parts.gate.requests).toHaveLength(APPROVAL_REQUEST_COUNT);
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
    expect(gate.requests).toHaveLength(CollectionSizes.empty);
  });
});

it('filters approved external write paths', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const network = commandFixtures.approvals([{ full: '/a' }]);
    const outcome = commandFixtures.outcome({
      violations: [
        commandFixtures.violation({ target: '/a' }),
        commandFixtures.violation({ target: '/b' }),
      ],
    });
    expect(findUnapproved(
      ctx,
      network,
      outcome,
    )).toEqual(['/b']);
    expect(network.approved).toEqual([{ full: '/a' }]);
  });
});

it('ignores non-write or internal violations', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    await Promise.resolve();
    const outcome = commandFixtures.outcome({
      violations: [
        commandFixtures.violation({
          kind: 'read',
          operation: 'net-connect',
          target: '/ignored',
        }),
        commandFixtures.violation({ target: path.join(ctx.sandbox.root, 'inside') }),
        commandFixtures.violation({ target: '/outside' }),
      ],
    });
    expect(findUnapproved(
      ctx,
      commandFixtures.approvals(),
      outcome,
    )).toEqual(['/outside']);
  });
});
