import * as path from 'node:path';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import type { Manager as JobManager } from '@/core/jobs/manager/manager.js';
import type { Options as JobManagerOptions } from '@/core/jobs/manager/options.js';
import { taskSupport as jobTaskSupport } from '@support/jobs/task-support.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { JobManagerFactory as RuntimeJobManagerFactory } from '@/core/jobs/runtime/job-manager-factory.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { support as sandboxSupport } from '@support/sandbox/support.js';
import { SymlinkSafeJobDirectoryPreparer } from '@/core/jobs/persistence/symlink-safe-job-directory-preparer.js';

interface JobFixture {
  readonly dir: string;
  readonly errors: Ro<ErrnoErrorNormalizer>;
  readonly factory: RuntimeJobManagerFactory;
  readonly manager: JobManager;
  readonly preparer: SymlinkSafeJobDirectoryPreparer;
  readonly root: string;
  readonly runtime: Ro<Runtime>;
}

/**
 * Creates the manager fixture.
 *
 * @param runtime The runtime input.
 * @param root The root input.
 * @param errors The errors input.
 * @param options The options input.
 * @returns The resulting value.
 */
const createManagerFixture = (
  runtime: Ro<Runtime>,
  root: string,
  errors: Ro<ErrnoErrorNormalizer>,
  options: Ro<JobManagerOptions>,
): JobFixture => {
  const factory: RuntimeJobManagerFactory = new RuntimeJobManagerFactory({
    errors,
    runtime,
  });
  const calls = new ErrorMappingFsCallRunner(errors);
  const preparer = new SymlinkSafeJobDirectoryPreparer({ calls, runtime });
  const dir: string = options.dir ?? path.join(root, 'jobs');
  return {
    dir,
    errors,
    factory,
    manager: factory.create({ ...options, dir }),
    preparer,
    root,
    runtime,
  };
};

/**
 * Handles the with runtime fixture operation.
 *
 * @param wrap The wrap input.
 * @param options The options input.
 * @param run The run input.
 */
const withRuntimeFixture = async (
  wrap: (runtime: Ro<Runtime>) => Ro<Runtime>,
  options: Ro<JobManagerOptions>,
  run: (fixture: Ro<JobFixture>) => Promise<void> | void,
): Promise<void> => {
  await sandboxSupport.withRootRuntime('fs-jobs-', async (runtime, root): Promise<void> => {
    const errors: ErrnoErrorNormalizer = new ErrnoErrorNormalizer();
    const fixture: JobFixture = createManagerFixture(
      wrap(runtime),
      root,
      errors,
      options,
    );
    try {
      await run(fixture);
    } finally {
      await fixture.manager.dispose();
    }
  });
};

/**
 * Handles the with manager operation.
 *
 * @param options The options input.
 * @param run The run input.
 */
const withManager = async (
  options: Ro<JobManagerOptions>,
  run: (fixture: Ro<JobFixture>) => Promise<void> | void,
): Promise<void> => {
  await withRuntimeFixture(
    (runtime: Ro<Runtime>): Ro<Runtime> => runtime,
    options,
    run,
  );
};

/**
 * Handles the with faulty manager operation.
 *
 * @param overrides The overrides input.
 * @param options The options input.
 * @param run The run input.
 */
const withFaultyManager = async (
  overrides: (runtime: Ro<Runtime>) => Readonly<Record<string, unknown>>,
  options: Ro<JobManagerOptions>,
  run: (fixture: Ro<JobFixture>) => Promise<void>,
): Promise<void> => {
  await withRuntimeFixture(
    (runtime: Ro<Runtime>): Ro<Runtime> => runtimeOverrideSupport.overrideRuntime(
      runtime,
      overrides(runtime),
    ),
    options,
    run,
  );
};

/**
 * Handles the with manager at operation.
 *
 * @param fixture The fixture input.
 * @param dir The dir input.
 * @param options The options input.
 * @param run The run input.
 */
const withManagerAt = async (
  fixture: Ro<JobFixture>,
  dir: string,
  options: Ro<JobManagerOptions>,
  run: (instance: Ro<JobManager>) => Promise<void>,
): Promise<void> => {
  const created: JobManager = fixture.factory.create({
    ...options,
    dir,
  });
  try {
    await run(created);
  } finally {
    await created.dispose();
  }
};

/**
 * Shared background job manager fixtures.
 */
export const support = {
  ...jobTaskSupport,
  withFaultyManager,
  withManager,
  withManagerAt,
};
