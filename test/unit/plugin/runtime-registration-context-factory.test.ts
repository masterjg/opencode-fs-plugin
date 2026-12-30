import { expect, it } from 'vitest';
import { PermissionGateFactory as HostPermissionGateFactory } from '@/core/permissions/host/permission-gate-factory.js';
import { NO_VALUE } from '@/core/no-value.js';
import { pluginSupport } from '@support/plugin/plugin-support.js';
import type { RegistrationContext } from '@/core/contracts/registration-context.js';
import type { FactoryHarness as RegistrationFactoryHarness } from '@support/plugin/registration/factory-harness.js';
import { support as registrationSupport } from '@support/plugin/registration/support.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import type { SetupContext } from '@/plugin/setup-context.js';

const REGISTRATION_CONCURRENCY = 2;

interface FixtureFields {
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Sandbox;
}

/**
 * Handles the wired context operation.
 *
 * @param harness The harness input.
 * @returns The resulting value.
 */
const wiredContext = (harness: Ro<RegistrationFactoryHarness>): SetupContext => pluginSupport.setupContext({
  options: {
    commandEnvFiles: ['a.env'],
    commandEnvVars: { key: 'value' },
    commandPaths: ['/bin'],
    concurrency: REGISTRATION_CONCURRENCY,
    jobDir: '/jobs',
  },
  permission: harness.permission(),
});

/**
 * Asserts the wiring.
 *
 * @param fixture The fixture input.
 * @param harness The harness input.
 * @param registration The registration input.
 */
const assertWiring = (
  fixture: Ro<FixtureFields>,
  harness: Ro<RegistrationFactoryHarness>,
  registration: Ro<RegistrationContext>,
): void => {
  expect(registration.jobs).toBe(harness.jobManager);
  expect(registration.runtime).toBe(fixture.runtime);
  expect(registration.sandbox).toBe(fixture.sandbox);
  expect(registration.concurrency).toBe(REGISTRATION_CONCURRENCY);
  expect(registration.tasks.limit).toBe(REGISTRATION_CONCURRENCY);
  expect(registration.permissionGates).toBeInstanceOf(HostPermissionGateFactory);
  expect(harness.jobOptions).toEqual([{ dir: '/jobs' }]);
  expect(harness.concurrency).toEqual([REGISTRATION_CONCURRENCY]);
  expect(harness.envFiles).toEqual([{ root: fixture.root, value: ['a.env'] }]);
  expect(harness.envVars).toEqual([{ key: 'value' }]);
  expect(harness.commandPaths).toEqual([
    {
      concurrency: REGISTRATION_CONCURRENCY,
      root: fixture.root,
      value: ['/bin'],
    },
  ]);
  expect(registration.commandEnvFiles).toEqual([
    { index: SequenceIndexes.first, path: '/env-file' },
  ]);
  expect(registration.commandEnvVars).toEqual({ alpha: 'beta' });
  expect(registration.commandPaths).toEqual(['/bin']);
};

/**
 * Asserts the empty options.
 *
 * @param fixture The parameter object.
 * @param fixture.root The fixture root input.
 * @param harness The harness input.
 * @param registration The registration input.
 */
const assertEmptyOptions = async (
  fixture: { readonly root: string },
  harness: Ro<RegistrationFactoryHarness>,
  registration: Ro<RegistrationContext>,
): Promise<void> => {
  expect(registration.concurrency).toBe(REGISTRATION_CONCURRENCY);
  expect(harness.jobOptions).toEqual([{}]);
  expect(harness.concurrency).toEqual([NO_VALUE]);
  expect(harness.envFiles).toStrictEqual([
    { root: fixture.root, value: NO_VALUE },
  ]);
  expect(harness.envVars).toEqual([NO_VALUE]);
  expect(harness.commandPaths).toStrictEqual([
    {
      concurrency: REGISTRATION_CONCURRENCY,
      root: fixture.root,
      value: NO_VALUE,
    },
  ]);
  const gate = registration.permissionGates.gateFor({
    agent: 'agent',
    id: 'call',
    messageID: 'message',
    sessionID: 'session',
  }, 'fs_demo');
  expect(await gate.rules()).toEqual([]);
};

it('wires resolved options, jobs, and runtime into a registration context', async (): Promise<void> => {
  await registrationSupport.withRegistration(async (fixture, harness): Promise<void> => {
    const registration = await harness.create(wiredContext(harness), fixture.sandbox);
    assertWiring(
      fixture,
      harness,
      registration,
    );
  });
});

it('uses empty options and handles absent permission sources', async (): Promise<void> => {
  await registrationSupport.withRegistration(async (fixture, harness): Promise<void> => {
    await assertEmptyOptions(
      fixture,
      harness,
      await harness.create(
        pluginSupport.setupContext(),
        fixture.sandbox,
      ),
    );
  });
});
