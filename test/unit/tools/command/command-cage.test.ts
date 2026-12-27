import { expect, it } from 'vitest';
import { BuildPolicy } from '@/tools/command/build-policy.js';
import { CageOptionsFor } from '@/tools/command/cage-options-for.js';
import { commandFixtures } from '@support/tools/command/command-fixtures.js';
import { contextFixture } from '@support/tools/command/context-fixture.js';
import { CreateCage } from '@/tools/command/create-cage.js';
import { LoadProcageApi } from '@/tools/command/load-procage-api.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { ProcageApiSource } from '@/tools/command/procage-api-source.js';
import { procageFixtures } from '@support/tools/command/procage-fixtures.js';
import type { ProcageModule } from '@/tools/command/procage-module.js';
import type { ProxyGapDetector } from '@/tools/command/proxy-gap-detector.js';
import { ProxyGapReason } from '@/tools/command/proxy-gap-reason.js';
import { ProxyUnsupportedError } from '@/tools/command/proxy-unsupported-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const decide = async (): Promise<boolean> => await Promise.resolve(true);

const loaderFor = (api: ProcageModule): ProcageApiSource => ({
  load: async (): Promise<ProcageModule> => await Promise.resolve(api),
});

const cageFor = (
  api: ProcageModule,
  gap: Ro<ProxyGapDetector> = new ProxyGapReason(),
): CreateCage => new CreateCage(
  loaderFor(api),
  new BuildPolicy(),
  new CageOptionsFor(),
  gap,
);

it('lazily loads and caches the procage module', async (): Promise<void> => {
  const { api } = procageFixtures.fakeProcage();
  let imports = ZERO;
  const loader = new LoadProcageApi(async (): Promise<ProcageModule> => {
    imports += ONE;
    await Promise.resolve();
    return api;
  });
  expect(await loader.load()).toBe(api);
  expect(await loader.load()).toBe(api);
  expect(imports).toBe(ONE);
  const failing = new LoadProcageApi(async (): Promise<ProcageModule> => {
    await Promise.resolve();
    throw new Error('module missing');
  });
  await expect(failing.load()).rejects.toMatchObject({
    code: 'unsupported',
    message: 'exec sandbox is unavailable: module missing',
  });
});

it('wraps the real procage module policy surface', async (): Promise<void> => {
  const actual = await new LoadProcageApi().load();
  expect(actual.policy.preset('agent_workspace', { workspace: '/tmp' }).toJSON()).toBeDefined();
  try {
    actual.policy.fromJSON(commandFixtures.policyDocument());
  } catch {}
});

it('creates direct cages without a proxy', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const fake = procageFixtures.fakeProcage();
    const cage = await cageFor(fake.api).create({
      ctx,
      input: commandFixtures.cagedInput(),
    });
    expect(typeof cage.spawn).toBe('function');
    expect(fake.calls).toEqual({ cages: ONE, withProxy: ZERO });
  });
});

it('creates proxied cages', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const fake = procageFixtures.fakeProcage();
    await cageFor(fake.api).create({
      ctx,
      input: commandFixtures.cagedInput({ network: decide }),
    });
    expect(fake.calls).toEqual({ cages: ONE, withProxy: ONE });
  });
});

it('maps direct policy and cage failures to unsupported errors', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const policyFail = procageFixtures.fakeProcage({ policyError: 'bad policy' });
    await expect(cageFor(policyFail.api).create({
      ctx,
      input: commandFixtures.cagedInput(),
    })).rejects.toMatchObject({
      code: 'unsupported',
      message: 'exec policy rejected: bad policy',
    });
    const cageFail = procageFixtures.fakeProcage({ cageError: 'bad cage' });
    await expect(cageFor(cageFail.api).create({
      ctx,
      input: commandFixtures.cagedInput(),
    })).rejects.toMatchObject({
      code: 'unsupported',
      message: 'exec policy rejected: bad cage',
    });
  });
});

it('maps proxied policy failures to gaps or unsupported errors', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const plan = {
      ctx,
      input: commandFixtures.cagedInput({ network: decide }),
    };
    const noGap = procageFixtures.fakeProcage({
      policyError: 'no proxy',
    });
    await expect(cageFor(noGap.api).create(plan)).rejects.toMatchObject({
      code: 'unsupported',
      message: 'exec policy rejected: no proxy',
    });
    const proxyFail = procageFixtures.fakeProcage({
      withProxyError: 'proxy absent',
    });
    const gap: ProxyGapDetector = { reason: (): string => 'proxy gap reason' };
    await expect(cageFor(proxyFail.api, gap).create(plan)).rejects.toThrow(ProxyUnsupportedError);
    await expect(cageFor(proxyFail.api, gap).create(plan)).rejects.toThrow('proxy gap reason');
  });
});
