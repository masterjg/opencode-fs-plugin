import { FactoryHarness as RegistrationFactoryHarness } from '@support/plugin/registration/factory-harness.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Fixture as SandboxFixture } from '@support/sandbox/fixture.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

/**
 * Handles the with registration operation.
 *
 * @param run The run input.
 */
const withRegistration = async (
  run: (fixture: Ro<SandboxFixture>, harness: Ro<RegistrationFactoryHarness>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const harness = new RegistrationFactoryHarness(fixture.runtime);
    await run(fixture, harness);
  });
};

/**
 * Registration test helper that builds a harness for a sandbox fixture.
 */
export const support = { withRegistration };
