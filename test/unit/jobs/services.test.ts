import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BoundedJobResultBounder } from '@/core/jobs/capacity/bounded-job-result-bounder.js';
import { ByteSafeUtf8Truncator } from '@/core/jobs/waiting/byte-safe-utf8-truncator.js';
import { ByteUnits } from '@/core/support/byte-units.js';
import { CleanupErrorTolerator } from '@/core/jobs/waiting/cleanup-error-tolerator.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ConfiguredJobLimitsResolver } from '@/core/jobs/capacity/configured-job-limits-resolver.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { support as jobSupport } from '@support/jobs/support.js';
import { LimitJobAdmissionPolicy } from '@/core/jobs/capacity/limit-job-admission-policy.js';
import { JobDirectoryResolver as RuntimeJobDirectoryResolver } from '@/core/jobs/runtime/job-directory-resolver.js';
import { JobTimer as RuntimeJobTimer } from '@/core/jobs/runtime/job-timer.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { SymlinkSafeJobDirectoryPreparer } from '@/core/jobs/persistence/symlink-safe-job-directory-preparer.js';
import { TimeUnits } from '@/core/support/time-units.js';

const DEFAULT_JOB_LIMIT = 8;
const DEFAULT_RETAINED_LIMIT = 64;
const CONFIGURED_NOW_MS = 10;
const CONFIGURED_JOB_LIMIT = 2;
const CONFIGURED_MAX_RESULT_BYTES = 16;
const CONFIGURED_RETAINED_LIMIT = 10;
const CONFIGURED_TTL_MS = 1;
const ONE_BYTE_LIMIT = 1;
const TWO_BYTE_LIMIT = 2;
const THREE_BYTE_LIMIT = 3;
const RESULT_BYTE_LIMIT = 20;
const TRUNCATION_INPUT_BYTES = 30;
const ADMISSION_CAPACITY = 2;
const TIMER_RUN_INCREMENT = 1;
const TIMER_DELAY_MS = 10;
const TIMER_WAIT_MS = 40;

it('resolves default and configured job limits', (): void => {
  const resolver = new ConfiguredJobLimitsResolver();
  const defaults = resolver.resolve({});
  expect(defaults).toMatchObject({
    limit: DEFAULT_JOB_LIMIT,
    maxResultBytes: ByteUnits.bytesPerMebibyte,
    retainedLimit: DEFAULT_RETAINED_LIMIT,
    ttlMs: TimeUnits.millisecondsPerHour,
  });
  expect(defaults.now()).toBeTypeOf('number');
  const fixedNow = (): number => CONFIGURED_NOW_MS;
  const configured = {
    limit: CONFIGURED_JOB_LIMIT,
    maxResultBytes: CONFIGURED_MAX_RESULT_BYTES,
    now: fixedNow,
    retainedLimit: CONFIGURED_RETAINED_LIMIT,
    ttlMs: CONFIGURED_TTL_MS,
  };
  const custom = resolver.resolve(configured);
  expect(custom).toEqual(configured);
});

it('resolves configured and runtime default job directories', async (): Promise<void> => {
  await jobSupport.withManager({}, (fixture): void => {
    const resolver = new RuntimeJobDirectoryResolver(fixture.runtime);
    expect(resolver.resolve('explicit')).toBe('explicit');
    const expected: string = path.join(
      fixture.runtime.tmpdir(),
      'opencode',
      'fs-jobs',
      String(process.pid),
    );
    expect(resolver.resolve()).toBe(expected);
  });
});

it('truncates UTF-8 text without splitting multibyte code points', (): void => {
  const truncator = new ByteSafeUtf8Truncator();
  expect(truncator.truncate('aébc', ONE_BYTE_LIMIT)).toBe('a');
  expect(truncator.truncate('aébc', TWO_BYTE_LIMIT)).toBe('a');
  expect(truncator.truncate('aébc', THREE_BYTE_LIMIT)).toBe('aé');
  expect(truncator.truncate('abc', CollectionSizes.empty)).toBe('');
});

it('bounds text and base64 job results with truncation metadata', (): void => {
  const bounder = new BoundedJobResultBounder({
    maxResultBytes: RESULT_BYTE_LIMIT,
    truncator: new ByteSafeUtf8Truncator(),
  });
  const small = bounder.bound({ content: 'small', metadata: { ok: true } });
  expect(small).toEqual({ content: 'small', metadata: { ok: true } });
  const large = { content: 'x'.repeat(TRUNCATION_INPUT_BYTES), metadata: { ok: true } };
  const bounded = bounder.bound(large);
  expect(bounded.content.endsWith('\n[truncated]')).toBe(true);
  expect(bounded.metadata).toMatchObject({
    originalBytes: TRUNCATION_INPUT_BYTES,
    truncated: true,
  });
  const binary = bounder.bound({
    content: 'A'.repeat(TRUNCATION_INPUT_BYTES),
    metadata: { encoding: 'base64' },
  });
  expect(binary).toEqual({
    content: '',
    metadata: {
      encoding: 'base64',
      originalBytes: TRUNCATION_INPUT_BYTES,
      truncated: true,
    },
  });
});

it('enforces job admission capacity and tolerates cleanup failures', async (): Promise<void> => {
  const policy = new LimitJobAdmissionPolicy(ADMISSION_CAPACITY);
  expect(() => {
    policy.assertCapacity(CollectionSizes.single);
  }).not.toThrow();
  expect(() => {
    policy.assertCapacity(ADMISSION_CAPACITY);
  }).toThrow();
  const cleaner = new CleanupErrorTolerator();
  await expect(cleaner.tolerate(async (): Promise<void> => await Promise.resolve()))
    .resolves.toBeUndefined();
  await expect(cleaner.tolerate(async (): Promise<void> => {
    await Promise.resolve();
    throw new Error('cleanup');
  })).resolves.toBeUndefined();
});

it('schedules, replaces, and cancels runtime job timers', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const timer = new RuntimeJobTimer(fixture.runtime);
    let firstRuns: number = CollectionSizes.empty;
    let secondRuns: number = CollectionSizes.empty;
    timer.schedule('job', TIMER_DELAY_MS, (): void => {
      firstRuns += TIMER_RUN_INCREMENT;
    });
    timer.schedule('job', TIMER_DELAY_MS, (): void => {
      secondRuns += TIMER_RUN_INCREMENT;
    });
    await jobSupport.sleep(fixture.runtime, TIMER_WAIT_MS);
    expect(firstRuns).toBe(CollectionSizes.empty);
    expect(secondRuns).toBe(CollectionSizes.single);
    timer.schedule('other', TIMER_DELAY_MS, (): void => {
      firstRuns += TIMER_RUN_INCREMENT;
    });
    timer.cancel('other');
    timer.cancel('missing');
    await jobSupport.sleep(fixture.runtime, TIMER_WAIT_MS);
    expect(firstRuns).toBe(CollectionSizes.empty);
  });
});

it('prepares nested job directories and rejects the filesystem root', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const nested: string = path.join(
      fixture.root,
      'a',
      'b',
      'jobs',
    );
    await fixture.preparer.prepare(nested);
    expect((await fixture.runtime.fs.stat(nested)).isDirectory()).toBe(true);
    await fixture.preparer.prepare(nested);
    await expect(fixture.preparer.prepare('/')).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('rejects symlinked and non-directory job directory components', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const target: string = path.join(fixture.root, 'target');
    await fixture.runtime.fs.mkdir(target, { recursive: true });
    const link: string = path.join(fixture.root, 'link');
    await fixture.runtime.fs.symlink(target, link);
    await expect(fixture.preparer.prepare(path.join(link, 'jobs')))
      .rejects.toMatchObject({ code: 'invalid' });
    const file: string = path.join(fixture.root, 'file');
    await fixture.runtime.fs.writeFile(file, 'x');
    await expect(fixture.preparer.prepare(path.join(file, 'jobs')))
      .rejects.toMatchObject({ code: 'not-directory' });
  });
});

it('maps job directory inspection failures to access errors', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const runtime = runtimeOverrideSupport.overrideRuntime(fixture.runtime, {
      lstat: async (): Promise<never> => {
        await Promise.resolve();
        throw jobSupport.codedError('EACCES', 'denied');
      },
    });
    const calls = new ErrorMappingFsCallRunner(fixture.errors);
    const preparer = new SymlinkSafeJobDirectoryPreparer({ calls, runtime });
    await expect(preparer.prepare(path.join(fixture.root, 'jobs')))
      .rejects.toMatchObject({ code: 'access' });
  });
});
