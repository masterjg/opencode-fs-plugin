import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BoundedJobResultBounder } from '@/core/jobs/capacity/bounded-job-result-bounder.js';
import { ByteSafeUtf8Truncator } from '@/core/jobs/waiting/byte-safe-utf8-truncator.js';
import { CleanupErrorTolerator } from '@/core/jobs/waiting/cleanup-error-tolerator.js';
import { ConfiguredJobLimitsResolver } from '@/core/jobs/capacity/configured-job-limits-resolver.js';
import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { support as jobSupport } from '@support/jobs/support.js';
import { KIBIBYTE } from '@/core/support/numbers/values/kibibyte.js';
import { LimitJobAdmissionPolicy } from '@/core/jobs/capacity/limit-job-admission-policy.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { JobDirectoryResolver as RuntimeJobDirectoryResolver } from '@/core/jobs/runtime/job-directory-resolver.js';
import { JobTimer as RuntimeJobTimer } from '@/core/jobs/runtime/job-timer.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import { SIXTY } from '@/core/support/numbers/values/sixty.js';
import { SymlinkSafeJobDirectoryPreparer } from '@/core/jobs/persistence/symlink-safe-job-directory-preparer.js';
import { TEN } from '@/core/support/numbers/values/ten.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('resolves default and configured job limits', (): void => {
  const resolver = new ConfiguredJobLimitsResolver();
  const defaults = resolver.resolve({});
  expect(defaults).toMatchObject({
    limit: EIGHT,
    maxResultBytes: KIBIBYTE * KIBIBYTE,
    retainedLimit: SIXTEEN * FOUR,
    ttlMs: SIXTY * SIXTY * THOUSAND,
  });
  expect(defaults.now()).toBeTypeOf('number');
  const fixed = (): number => TEN;
  const custom = resolver.resolve({
    limit: TWO,
    maxResultBytes: SIXTEEN,
    now: fixed,
    retainedLimit: TEN,
    ttlMs: ONE,
  });
  expect(custom).toEqual({
    limit: TWO,
    maxResultBytes: SIXTEEN,
    now: fixed,
    retainedLimit: TEN,
    ttlMs: ONE,
  });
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
  expect(truncator.truncate('aébc', ONE)).toBe('a');
  expect(truncator.truncate('aébc', TWO)).toBe('a');
  expect(truncator.truncate('aébc', THREE)).toBe('aé');
  expect(truncator.truncate('abc', ZERO)).toBe('');
});

it('bounds text and base64 job results with truncation metadata', (): void => {
  const bounder = new BoundedJobResultBounder({
    maxResultBytes: TEN + TEN,
    truncator: new ByteSafeUtf8Truncator(),
  });
  const small = bounder.bound({ content: 'small', metadata: { ok: true } });
  expect(small).toEqual({ content: 'small', metadata: { ok: true } });
  const large = { content: 'x'.repeat(TEN + TEN + TEN), metadata: { ok: true } };
  const bounded = bounder.bound(large);
  expect(bounded.content.endsWith('\n[truncated]')).toBe(true);
  expect(bounded.metadata).toMatchObject({
    originalBytes: TEN + TEN + TEN,
    truncated: true,
  });
  const binary = bounder.bound({
    content: 'A'.repeat(TEN + TEN + TEN),
    metadata: { encoding: 'base64' },
  });
  expect(binary).toEqual({
    content: '',
    metadata: {
      encoding: 'base64',
      originalBytes: TEN + TEN + TEN,
      truncated: true,
    },
  });
});

it('enforces job admission capacity and tolerates cleanup failures', async (): Promise<void> => {
  const policy = new LimitJobAdmissionPolicy(TWO);
  expect(() => {
    policy.assertCapacity(ONE);
  }).not.toThrow();
  expect(() => {
    policy.assertCapacity(TWO);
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
    let first: number = ZERO;
    let second: number = ZERO;
    timer.schedule('job', TEN, (): void => {
      first += ONE;
    });
    timer.schedule('job', TEN, (): void => {
      second += ONE;
    });
    await jobSupport.sleep(fixture.runtime, TEN * FOUR);
    expect(first).toBe(ZERO);
    expect(second).toBe(ONE);
    timer.schedule('other', TEN, (): void => {
      first += ONE;
    });
    timer.cancel('other');
    timer.cancel('missing');
    await jobSupport.sleep(fixture.runtime, TEN * FOUR);
    expect(first).toBe(ZERO);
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
