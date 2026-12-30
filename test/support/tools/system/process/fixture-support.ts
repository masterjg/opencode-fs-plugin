import type { Config as ProcConfig } from '@support/tools/system/process/config.js';
import { runtimeSupport as procRuntimeSupport } from '@support/tools/system/process/runtime-support.js';
import type { Seed as ProcSeed } from '@support/tools/system/process/seed.js';
import { RecordingPermissionGate } from '@support/fs/recording-permission-gate.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { runContextSupport } from '@support/tool/run-context-support.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';

interface ProcFixture {
  readonly ctx: RunContext;
  readonly permission: RecordingPermissionGate;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
  readonly sandbox: Ro<Sandbox>;
}

/**
 * Handles the with proc operation.
 *
 * @param config The config input.
 * @param run The run input.
 */
const withProc = async function withProc(
  config: Ro<ProcConfig>,
  run: (fixture: Ro<ProcFixture>) => Promise<void> | void,
): Promise<void> {
  await sandboxSupport.withSandbox(async (fixture): Promise<void> => {
    const byPid: ReadonlyMap<number, Ro<ProcSeed>> = new Map(
      config.processes.map((seed: Ro<ProcSeed>): [number, Ro<ProcSeed>] => [seed.pid, seed]),
    );
    const overrides: Readonly<Record<string, unknown>> = procRuntimeSupport.makeOverrides(
      fixture.runtime,
      config,
      byPid,
    );
    const runtime: Ro<Runtime> = runtimeOverrideSupport.overrideRuntime(fixture.runtime, overrides);
    const permission: RecordingPermissionGate = new RecordingPermissionGate();
    const ctx: RunContext = runContextSupport.create({
      permission,
      runtime,
      sandbox: fixture.sandbox,
    });
    await run({
      ...fixture,
      ctx,
      permission,
      runtime,
    });
  });
};

/**
 * Shared synthetic /proc and /etc/passwd runtime fixtures for process tool tests.
 */
export const fixtureSupport = {
  makeStatRow: procRuntimeSupport.makeStatRow,
  withProc,
};
