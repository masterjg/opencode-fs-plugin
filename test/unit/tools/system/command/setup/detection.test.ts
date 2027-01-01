import * as path from 'node:path';
import type * as Procage from 'procage';
import { expect, it } from 'vitest';
import { AbortPromise } from '@/core/runtime/abort/abort-promise.js';
import { approvalFixtures } from '@support/tools/system/command/approval-fixtures.js';
import { AssertNotAborted } from '@/tools/system/command/guards/assert-not-aborted.js';
import type { Executor as AttemptExecutor } from '@/tools/system/command/attempt/executor.js';
import { Attempts } from '@/tools/system/command/run/attempts.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { CommandInvocation } from '@/tools/system/command/execution/command-invocation.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { DecideNetwork } from '@/tools/system/command/approval/decide-network.js';
import { DecidePath } from '@/tools/system/command/approval/decide-path.js';
import { gates } from '@support/tools/system/command/gates.js';
import { IsAborted } from '@/tools/system/command/guards/is-aborted.js';
import { Approvals as NetworkApprovals } from '@/tools/system/command/network/approvals.js';
import type { Attempt as NetworkAttempt } from '@/tools/system/command/network/attempt.js';

const FLOW_PORT = 0;

const FLOW_RUN_NUMBER = 0;

const APPROVAL_TIMEOUT_MS = 10;

const flow: Procage.Flow = {
  host: 'example.test',
  port: FLOW_PORT,
  protocol: 'http',
  run: FLOW_RUN_NUMBER,
};

it('reports abort state and asserts non-aborted signals', (): void => {
  const detector = new IsAborted();
  const asserter = new AssertNotAborted(detector);
  const controller = new AbortController();
  expect(detector.isAborted(controller.signal)).toBe(false);
  expect((): void => {
    asserter.check(controller.signal);
  }).not.toThrow();
  controller.abort();
  expect(detector.isAborted(controller.signal)).toBe(true);
  expect((): void => {
    asserter.check(controller.signal);
  }).toThrow('exec interrupted.');
});

it('decides proxied flows from permission assertion results', async (): Promise<void> => {
  const seen: string[] = [];
  const decide = new DecideNetwork().create(async (resource: string): Promise<void> => {
    await Promise.resolve();
    seen.push(resource);
  });
  expect(await decide(flow)).toBe(true);
  expect(seen).toEqual(['example.test']);
});

it('keeps network assertions bound through attempt wiring', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const network = gates.approvals();
    const attempt: NetworkAttempt = {
      mode: 'proxy',
      outcome: commandFixtures.outcome(),
    };
    const executor: AttemptExecutor = {
      /**
       * Invokes the captured assertion as a plain callback.
       *
       * @param runCtx The ctx input.
       * @param runBase The base input.
       * @param assertNetwork The assertion input.
       * @returns The completed attempt.
       */
      execute: async (runCtx, runBase, assertNetwork): Promise<NetworkAttempt> => {
        expect(runCtx).toBeDefined();
        expect(runBase).toBeDefined();
        await assertNetwork('example.test');
        return attempt;
      },
    };
    const attempts = new Attempts(executor, {
      /**
       * Returns the completed attempt.
       *
       * @returns The completed attempt.
       */
      approve: async (): Promise<NetworkAttempt> => {
        await Promise.resolve();
        return attempt;
      },
    });
    await attempts.run(
      ctx,
      commandFixtures.cagedInput(),
      network,
    );
    expect(network.resources).toEqual(['example.test']);
  });
});

it('denies external opens when approval never settles', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx, runtime }): Promise<void> => {
    const outside = await runtime.createTempRoot('fs-command-stuck-');
    const decider = new DecidePath().create(ctx, APPROVAL_TIMEOUT_MS);
    expect(await decider({
      access: 'read',
      creates: false,
      path: path.join(outside, 'file.txt'),
      run: FLOW_RUN_NUMBER,
    })).toBe(false);
  }, { permission: commandFixtures.neverResolvingGate });
});

it('denies proxied flows when an ask is rejected', async (): Promise<void> => {
  const approvals = new NetworkApprovals(
    gates.askRejectGate,
    [],
    new AbortController().signal,
  );
  const decide = new DecideNetwork().create(approvals.assert.bind(approvals));
  expect(await decide(flow)).toBe(false);
  expect(approvals.resources).toEqual([]);
});

it('rejects network assertions when the call signal is aborted', async (): Promise<void> => {
  const controller = new AbortController();
  controller.abort();
  const approvals = new NetworkApprovals(
    gates.askRejectGate,
    [],
    controller.signal,
  );
  await expect(approvals.assert(flow.host)).rejects.toThrow();
});

it('denies proxied flows when the assertion fails', async (): Promise<void> => {
  const denied = new DecideNetwork().create(async (): Promise<void> => {
    await Promise.resolve();
    throw new Error('denied');
  });
  expect(await denied(flow)).toBe(false);
});

it('denies external opens when the call signal is aborted', async (): Promise<void> => {
  const controller = new AbortController();
  controller.abort();
  await contextFixture.withContext(async ({ ctx, runtime }): Promise<void> => {
    const outside = await runtime.createTempRoot('fs-command-aborted-');
    const decider = new DecidePath().create(ctx);
    const request: Procage.PathRequest = {
      access: 'read',
      creates: false,
      path: path.join(outside, 'file.txt'),
      run: FLOW_RUN_NUMBER,
    };
    expect(await decider(request)).toBe(false);
  }, { permission: commandFixtures.neverResolvingGate, signal: controller.signal });
});

it('skips approval candidates when the call signal is aborted', async (): Promise<void> => {
  const controller = new AbortController();
  controller.abort();
  const approved = await approvalFixtures.approveFile(
    commandFixtures.neverResolvingGate,
    APPROVAL_TIMEOUT_MS,
    controller.signal,
  );
  expect(approved).toEqual([]);
});

it('aborts a derived context when the deadline passes', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const [derived, release] = CommandInvocation.deadlineContext(ctx, APPROVAL_TIMEOUT_MS);
    expect(derived.signal.aborted).toBe(false);
    await AbortPromise.wait(derived.signal);
    expect(derived.signal.aborted).toBe(true);
    release();
    const parent = new AbortController();
    parent.abort();
    const [derivedAborted, releaseAborted] = CommandInvocation.deadlineContext(
      { ...ctx, signal: parent.signal },
      APPROVAL_TIMEOUT_MS,
    );
    expect(derivedAborted.signal.aborted).toBe(true);
    releaseAborted();
  });
});
