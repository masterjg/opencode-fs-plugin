import * as path from 'node:path';
import { expect, it } from 'vitest';
import { BoundedJobResultBounder } from '@/core/jobs/capacity/bounded-job-result-bounder.js';
import { ByteSafeUtf8Truncator } from '@/core/jobs/waiting/byte-safe-utf8-truncator.js';
import { CleanupErrorTolerator } from '@/core/jobs/waiting/cleanup-error-tolerator.js';
import { ConfiguredJobLimitsResolver } from '@/core/jobs/capacity/configured-job-limits-resolver.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { support as jobSupport } from '@support/jobs/support.js';
import { LimitJobAdmissionPolicy } from '@/core/jobs/capacity/limit-job-admission-policy.js';
import { JobDirectoryResolver as RuntimeJobDirectoryResolver } from '@/core/jobs/runtime/job-directory-resolver.js';
import { JobTimer as RuntimeJobTimer } from '@/core/jobs/runtime/job-timer.js';
import { runtimeOverrideSupport } from '@support/environment/runtime-override-support.js';
import { SymlinkSafeJobDirectoryPreparer } from '@/core/jobs/persistence/symlink-safe-job-directory-preparer.js';
import { Values } from '@/core/support/numbers/values.js';

it('resolves default and configured job limits', (): void => {
  const resolver = new ConfiguredJobLimitsResolver();
  const defaults = resolver.resolve({});
  expect(defaults).toMatchObject({
    limit: Digits.eight,
    maxResultBytes: Values.kibibyte * Values.kibibyte,
    retainedLimit: Values.sixteen * Digits.four,
    ttlMs: Values.sixty * Values.sixty * Values.thousand,
  });
  expect(defaults.now()).toBeTypeOf('number');
  const fixed = (): number => Values.ten;
  const configured = {
    limit: Digits.two,
    maxResultBytes: Values.sixteen,
    now: fixed,
    retainedLimit: Values.ten,
    ttlMs: Digits.one,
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
  expect(truncator.truncate('aébc', Digits.one)).toBe('a');
  expect(truncator.truncate('aébc', Digits.two)).toBe('a');
  expect(truncator.truncate('aébc', Digits.three)).toBe('aé');
  expect(truncator.truncate('abc', Digits.zero)).toBe('');
});

it('bounds text and base64 job results with truncation metadata', (): void => {
  const bounder = new BoundedJobResultBounder({
    maxResultBytes: Values.ten + Values.ten,
    truncator: new ByteSafeUtf8Truncator(),
  });
  const small = bounder.bound({ content: 'small', metadata: { ok: true } });
  expect(small).toEqual({ content: 'small', metadata: { ok: true } });
  const large = { content: 'x'.repeat(Values.ten + Values.ten + Values.ten), metadata: { ok: true } };
  const bounded = bounder.bound(large);
  expect(bounded.content.endsWith('\n[truncated]')).toBe(true);
  expect(bounded.metadata).toMatchObject({
    originalBytes: Values.ten + Values.ten + Values.ten,
    truncated: true,
  });
  const binary = bounder.bound({
    content: 'A'.repeat(Values.ten + Values.ten + Values.ten),
    metadata: { encoding: 'base64' },
  });
  expect(binary).toEqual({
    content: '',
    metadata: {
      encoding: 'base64',
      originalBytes: Values.ten + Values.ten + Values.ten,
      truncated: true,
    },
  });
});

it('enforces job admission capacity and tolerates cleanup failures', async (): Promise<void> => {
  const policy = new LimitJobAdmissionPolicy(Digits.two);
  expect(() => {
    policy.assertCapacity(Digits.one);
  }).not.toThrow();
  expect(() => {
    policy.assertCapacity(Digits.two);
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
    let first: number = Digits.zero;
    let second: number = Digits.zero;
    timer.schedule('job', Values.ten, (): void => {
      first += Digits.one;
    });
    timer.schedule('job', Values.ten, (): void => {
      second += Digits.one;
    });
    await jobSupport.sleep(fixture.runtime, Values.ten * Digits.four);
    expect(first).toBe(Digits.zero);
    expect(second).toBe(Digits.one);
    timer.schedule('other', Values.ten, (): void => {
      first += Digits.one;
    });
    timer.cancel('other');
    timer.cancel('missing');
    await jobSupport.sleep(fixture.runtime, Values.ten * Digits.four);
    expect(first).toBe(Digits.zero);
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
