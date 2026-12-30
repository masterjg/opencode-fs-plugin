import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

interface ContextFixture {
  readonly ctx: RunContext & { readonly sessionID?: string };
  readonly permission: RecordingPermissionGate;
  readonly root: string;
}

interface ContextParts {
  readonly jobs?: Ro<JobManager>;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
  readonly sessionID?: string;
}

/**
 * Builds the configured value.
 *
 * @param parts The parts input.
 * @returns The resulting value.
 */
const build = (parts: Ro<ContextParts>): ContextFixture => {
  const permission = new RecordingPermissionGate();
  const base: RunContext = runContextSupport.create({
    permission,
    runtime: parts.runtime,
    sandbox: parts.sandbox,
  });
  const withJobs: RunContext = typeof parts.jobs === 'undefined'
    ? base
    : {
      ...base,
      jobs: parts.jobs,
    };
  if (typeof parts.sessionID === 'undefined') {
    return {
      ctx: withJobs,
      permission,
      root: parts.root,
    };
  }
  return {
    ctx: {
      ...withJobs,
      sessionID: parts.sessionID,
    },
    permission,
    root: parts.root,
  };
};

/**
 * Handles the with context operation.
 *
 * @param run The run input.
 * @param sessionID The session id input.
 * @param jobs The jobs input.
 */
const withContext = async function withContext(
  run: (fixture: Ro<ContextFixture>) => Promise<void> | void,
  sessionID?: string,
  jobs?: Ro<JobManager>,
): Promise<void> {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    await run(build({
      root: fixture.root,
      runtime: fixture.runtime,
      sandbox: fixture.sandbox,
      ...typeof jobs === 'undefined' ? {} : { jobs },
      ...typeof sessionID === 'undefined' ? {} : { sessionID },
    }));
  });
};

/**
 * Shared sandbox-backed run contexts for process tool tests.
 */
export const contextSupport = {
  withContext,
};
