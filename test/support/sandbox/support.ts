import { fixtureSetup as sandboxFixtureSetup } from '@support/sandbox/fixture-setup.js';
import { lifecycle as sandboxLifecycle } from '@support/sandbox/lifecycle.js';

/**
 * Shared sandbox test fixtures and lifecycle wrappers.
 */
export const support = {
  entryNames: sandboxFixtureSetup.entryNames,
  makeLink: sandboxFixtureSetup.makeLink,
  makeMkdir: sandboxFixtureSetup.makeMkdir,
  makeWriter: sandboxFixtureSetup.makeWriter,
  withRootRuntime: sandboxLifecycle.withRootRuntime,
  withSandbox: sandboxLifecycle.withSandbox,
  withSandboxFactory: sandboxLifecycle.withSandboxFactory,
  withSandboxOutside: sandboxLifecycle.withSandboxOutside,
};
