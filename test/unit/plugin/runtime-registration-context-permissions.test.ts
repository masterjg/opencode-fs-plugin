import { expect, it } from 'vitest';
import type { AgentInfoSource } from '@/core/permissions/agent-info-source.js';
import type { Context as PermissionContext } from '@/core/permissions/context.js';
import type { Gate as PermissionGate } from '@/core/permissions/gate/gate.js';
import type { InfoSnapshot as PermissionInfoSnapshot } from '@/core/permissions/info-snapshot.js';
import type { Rule as PermissionRule } from '@/core/permissions/rule/rule.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import { Values as RecordingValues } from '@support/plugin/recording/values.js';
import { FactoryHarness as RegistrationFactoryHarness } from '@support/plugin/registration/factory-harness.js';
import { support as registrationSupport } from '@support/plugin/registration/support.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import type { SessionInfoSource } from '@/core/permissions/session-info-source.js';

const identity: PermissionContext = {
  agent: 'agent-1',
  id: 'call',
  messageID: 'message',
  sessionID: 'session-1',
};

const allowRule: PermissionRule = {
  action: 'fs_demo',
  effect: 'allow',
  resource: 'a',
};

const denyRule: PermissionRule = {
  action: 'fs_demo',
  effect: 'deny',
  resource: 'b',
};

const permissionSource = {
  id: 'call',
  messageID: 'message',
  type: 'tool',
};

/**
 * Creates the source.
 *
 * @param calls The calls input.
 * @param result The result input.
 * @returns The resulting value.
 */
const makeSource = (
  calls: Ro<RecordingValues>,
  result: PermissionInfoSnapshot,
): { readonly get: (input: unknown) => Promise<PermissionInfoSnapshot> } => ({
  /**
   * Gets the configured value.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  get: async (input: unknown): Promise<PermissionInfoSnapshot> => {
    await Promise.resolve();
    calls.add(input);
    return result;
  },
});

/**
 * Handles the agent source operation.
 *
 * @param calls The calls input.
 * @returns The resulting value.
 */
const agentSource = (calls: Ro<RecordingValues>): AgentInfoSource => makeSource(
  calls,
  { data: { permissions: [allowRule] } },
);

/**
 * Handles the session source operation.
 *
 * @param calls The calls input.
 * @returns The resulting value.
 */
const sessionSource = (calls: Ro<RecordingValues>): SessionInfoSource => makeSource(
  calls,
  { permissions: [denyRule] },
);

/**
 * Asserts the rules.
 *
 * @param fixture The parameter object.
 * @param fixture.runtime The fixture runtime input.
 * @param fixture.sandbox The fixture sandbox input.
 * @param agentCalls The agent calls input.
 * @param sessionCalls The session calls input.
 */
const assertRules = async (
  fixture: { readonly runtime: Ro<Runtime>; readonly sandbox: Sandbox },
  agentCalls: Ro<RecordingValues>,
  sessionCalls: Ro<RecordingValues>,
): Promise<void> => {
  const harness = new RegistrationFactoryHarness(fixture.runtime);
  const context = pluginSupport.setupContext({
    agent: agentSource(agentCalls),
    location: {
      directory: '/custom/repo',
      project: { canonical: '/canonical/repo' },
    },
    session: sessionSource(sessionCalls),
  });
  const registration = await harness.create(context, fixture.sandbox);
  const gate = registration.permissionGates.gateFor(identity, 'fs_demo');
  expect(await gate.rules()).toEqual([allowRule, denyRule]);
  expect(agentCalls.values).toEqual([{
    agentID: 'agent-1',
    location: { directory: '/custom/repo' },
  }]);
  expect(sessionCalls.values).toEqual([{ sessionID: 'session-1' }]);
  expect(harness.permissionRequests).toEqual([]);
};

/**
 * Handles the gated registration operation.
 *
 * @param harness The harness input.
 * @param sandbox The sandbox input.
 * @returns The resulting value.
 */
const gatedRegistration = async (
  harness: Ro<RegistrationFactoryHarness>,
  sandbox: Ro<Sandbox>,
): Promise<PermissionGate> => {
  const context = pluginSupport.setupContext({ permission: harness.permission() });
  const registration = await harness.create(context, sandbox);
  return registration.permissionGates.gateFor(identity, 'fs_demo');
};

it('reads rules from provided agent and session sources', async (): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const agentCalls = new RecordingValues();
    const sessionCalls = new RecordingValues();
    await assertRules(
      fixture,
      agentCalls,
      sessionCalls,
    );
  });
});

it('authorizes entries through host permission asserts and sandbox resources', async (): Promise<void> => {
  await registrationSupport.withRegistration(async (fixture, harness): Promise<void> => {
    const gate = await gatedRegistration(harness, fixture.sandbox);
    const target = await fixture.sandbox.resolveForCreate('nested/file');
    await gate.assert([{ boundary: target.full, target }]);
    expect(harness.permissionRequests).toEqual([{
      action: 'fs_demo',
      agent: 'agent-1',
      resources: [fixture.sandbox.resource(target.full)],
      save: [fixture.sandbox.resource(target.full)],
      sessionID: 'session-1',
      source: permissionSource,
    }]);
  });
});

it('authorizes outside entries via external directory permission requests', async (): Promise<void> => {
  await sandboxSupport.withSandboxOutside(async (fixture): Promise<void> => {
    const harness = new RegistrationFactoryHarness(fixture.runtime);
    const gate = await gatedRegistration(harness, fixture.sandbox);
    await fixture.link('outside-link', fixture.outsideFile);
    const outside = await fixture.sandbox.resolveFollow('outside-link');
    await gate.assertExternal([{ boundary: fixture.outsideDir, target: outside }]);
    expect(harness.find).toEqual([fixture.outsideDir]);
    expect(harness.permissionRequests).toEqual([{
      action: 'external_directory',
      agent: 'agent-1',
      resources: [`${fixture.outsideDir}/*`],
      save: ['/repo-root/*'],
      sessionID: 'session-1',
      source: permissionSource,
    }]);
  });
});
