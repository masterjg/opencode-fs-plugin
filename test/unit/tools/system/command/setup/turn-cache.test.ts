import * as path from 'node:path';
import type * as Procage from 'procage';
import { expect, it } from 'vitest';
import { approvalFixtures } from '@support/tools/system/command/approval-fixtures.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { DecidePath } from '@/tools/system/command/approval/decide-path.js';
import { gates } from '@support/tools/system/command/gates.js';
import { PendingAskTracker } from '@/core/runtime/abort/pending-ask-tracker.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';

const REQUEST_RUN_NUMBER = 1;

const HOST = 'example.test';

/**
 * Builds a procage open request for one path.
 *
 * @param target The target input.
 * @returns The resulting value.
 */
const readRequest = function readRequest(target: string): Procage.PathRequest {
  return {
    access: 'read',
    creates: false,
    path: target,
    run: REQUEST_RUN_NUMBER,
  };
};

/**
 * Returns the context stamped with one turn's session and message identity.
 *
 * @param ctx The ctx input.
 * @param sessionID The session id input.
 * @param messageID The message id input.
 * @returns The resulting value.
 */
const turnContext = function turnContext(
  ctx: Ro<RunContext>,
  sessionID: string,
  messageID: string,
): Ro<RunContext> {
  return {
    ...ctx,
    messageID,
    pendingAsks: new PendingAskTracker(),
    sessionID,
  };
};

it('reuses a network allow across approvals instances within one turn', async (): Promise<void> => {
  const gate = approvalFixtures.egressGate(
    'fs_command_network',
    '*',
    'ask',
  );
  await approvalFixtures.turnApprovals(
    gate,
    'turn-net-session',
    'turn-net-message',
  ).assert(HOST);
  await approvalFixtures.turnApprovals(
    gate,
    'turn-net-session',
    'turn-net-message',
  ).assert(HOST);
  expect(gate.trusted).toEqual([[HOST]]);
  await approvalFixtures.turnApprovals(
    gate,
    'turn-net-session',
    'turn-net-next',
  ).assert(HOST);
  expect(gate.trusted).toHaveLength(CollectionSizes.single + CollectionSizes.single);
});

it('allows a ruled host by default within one turn without a gate assertion', async (): Promise<void> => {
  const gate = approvalFixtures.egressGate(
    'fs_command_network',
    '*',
    'allow',
  );
  await approvalFixtures.turnApprovals(
    gate,
    'turn-default-session',
    'turn-default-message',
  ).assert(HOST);
  expect(gate.trusted).toHaveLength(CollectionSizes.empty);
});

it('reuses a network denial across approvals instances within one turn', async (): Promise<void> => {
  let ruleCalls = CollectionSizes.empty;
  const countingGate = {
    ...gates.askRejectGate,

    /**
     * Handles the rules operation.
     *
     * @returns The resulting value.
     */
    rules: async (): Promise<Awaited<ReturnType<typeof gates.askRejectGate.rules>>> => {
      ruleCalls += CollectionSizes.single;
      return await gates.askRejectGate.rules();
    },
  };
  await expect(approvalFixtures.turnApprovals(
    countingGate,
    'turn-deny-session',
    'turn-deny-message',
  ).assert(HOST)).rejects.toThrow();
  await expect(approvalFixtures.turnApprovals(
    countingGate,
    'turn-deny-session',
    'turn-deny-message',
  ).assert(HOST)).rejects.toThrow();
  expect(ruleCalls).toBe(CollectionSizes.single);
});

/**
 * Decides each named file through a fresh decider bound to the turn context.
 *
 * @param turn The turn input.
 * @param outside The outside input.
 * @param names The names input.
 * @returns The resulting value.
 */
const decideFiles = async function decideFiles(
  turn: Ro<RunContext>,
  outside: string,
  names: readonly string[],
): Promise<boolean[]> {
  return await Promise.all(names.map(
    async (name: string): Promise<boolean> => await new DecidePath().create(turn)(readRequest(path.join(
      outside,
      name,
    ))),
  ));
};

it('reuses a path allow across deciders within one turn', async (): Promise<void> => {
  await contextFixture.withContext(async (fixture): Promise<void> => {
    const outside: string = await fixture.runtime.createTempRoot('fs-command-turn-');
    const turn = turnContext(
      fixture.ctx,
      'turn-path-session',
      'turn-path-message',
    );
    expect(await decideFiles(
      turn,
      outside,
      ['a.txt', 'b.txt'],
    )).toEqual([true, true]);
    expect(fixture.gate.requests).toHaveLength(CollectionSizes.single);
  });
});

it('reuses a path denial within one turn and re-asks on the next turn', async (): Promise<void> => {
  const gate = contextFixture.gate();
  gate.rejectExternal = true;
  await contextFixture.withContext(async (fixture): Promise<void> => {
    const outside: string = await fixture.runtime.createTempRoot('fs-command-turn-deny-');
    const turn = turnContext(
      fixture.ctx,
      'turn-path-deny-session',
      'turn-path-deny-message',
    );
    expect(await decideFiles(
      turn,
      outside,
      ['a.txt', 'b.txt'],
    )).toEqual([false, false]);
    expect(gate.requests).toHaveLength(CollectionSizes.single);
    const nextTurn = turnContext(
      fixture.ctx,
      'turn-path-deny-session',
      'turn-path-deny-next',
    );
    expect(await decideFiles(
      nextTurn,
      outside,
      ['c.txt'],
    )).toEqual([false]);
    expect(gate.requests).toHaveLength(CollectionSizes.single + CollectionSizes.single);
  }, { permission: gate });
});
