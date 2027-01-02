import * as path from 'node:path';
import { expect, it } from 'vitest';
import { approvalFixtures } from '@support/tools/system/command/approval-fixtures.js';
import { ApproveDeniedPaths } from '@/tools/system/command/approval/approve-denied-paths.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { ExistingBoundary } from '@/tools/system/command/surface/existing-boundary.js';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import { PendingAskTracker } from '@/core/runtime/abort/pending-ask-tracker.js';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import { sandboxOverrideSupport } from '@support/fs/sandbox-override-support.js';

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
      /**
       * Resolves the existing.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      resolveExisting: async (target: string): Promise<ResolvedTarget> => {
        await Promise.resolve();
        return target === '/' ? approvalFixtures.targetOf('/', '/') : await Promise.reject(new Error('missing'));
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
    const boundaries = approvalFixtures.boundaryStub(
      dir,
      file,
      path.join(parts.root, 'absent'),
    );
    const network = commandFixtures.approvals();
    const approved = await new ApproveDeniedPaths(boundaries).approve(parts.ctx, network, [
      'dir',
      'file',
      'file',
      'stat-fail',
      'missing',
    ]);
    expect(approved).toEqual([
      { full: await parts.runtime.fs.realpath(dir) },
      { full: await parts.runtime.fs.realpath(parts.root) },
    ]);
    expect(parts.gate.requests).toHaveLength(approvalFixtures.approvalRequestCount);
  });
});

it('skips candidates when the permission gate rejects approval', async (): Promise<void> => {
  await contextFixture.withContext(async (parts): Promise<void> => {
    const dir: string = path.join(parts.root, 'dir');
    await parts.runtime.fs.mkdir(dir);
    const network = commandFixtures.approvals();
    const boundaries = approvalFixtures.boundaryStub(
      dir,
      dir,
      dir,
    );
    const approved = await new ApproveDeniedPaths(boundaries).approve(
      parts.ctx,
      network,
      ['dir'],
    );
    expect(approved).toEqual([]);
  }, { permission: commandFixtures.rejectGate });
});

it('skips candidates when approval is interrupted', async (): Promise<void> => {
  const controller = new AbortController();
  controller.abort();
  const approved = await approvalFixtures.approveFile(
    commandFixtures.neverResolvingGate,
    controller.signal,
  );
  expect(approved).toEqual([]);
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
    const boundaries = approvalFixtures.boundaryStub(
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
      violations: [commandFixtures.violation({ target: '/a' }), commandFixtures.violation({ target: '/b' })],
    });
    expect(approvalFixtures.findUnapproved(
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
    expect(approvalFixtures.findUnapproved(
      ctx,
      commandFixtures.approvals(),
      outcome,
    )).toEqual(['/outside']);
  });
});

it('ignores generic catch-all rules when no networking permission exists', async (): Promise<void> => {
  const gate = approvalFixtures.egressGate(
    '*',
    '*',
    'deny',
  );
  await approvalFixtures.turnApprovals(
    gate,
    'turn-generic-session',
    'turn-generic-message',
  ).assert('example.test');
  expect(gate.trusted).toHaveLength(CollectionSizes.empty);
});

it('asserts hosts when an fs namespace rule governs networking', async (): Promise<void> => {
  const gate = approvalFixtures.egressGate(
    'fs_*',
    '*',
    'deny',
  );
  const tracker = new PendingAskTracker();
  await new NetworkApprovals(
    gate,
    [],
    { pendingAsks: tracker },
  ).assert('example.test');
  expect(gate.trusted).toEqual([['example.test']]);
  expect(tracker.asking).toBe(false);
});
