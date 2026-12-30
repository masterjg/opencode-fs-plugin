import { expect, it } from 'vitest';
import { Policy as BuildPolicy } from '@/tools/system/command/build/policy.js';
import { OptionsFor as CageOptionsFor } from '@/tools/system/command/cage/options-for.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import { contextFixture } from '@support/tools/system/command/context-fixture.js';
import { CreateCage } from '@/tools/system/command/guards/create-cage.js';
import { LoadProcageApi } from '@/tools/system/command/surface/load-procage-api.js';
import { Policy } from 'procage';
import type { ApiSource as ProcageApiSource } from '@/tools/system/command/procage/api-source.js';
import { procageFixtures } from '@support/tools/system/command/procage-fixtures.js';
import type { Module as ProcageModule } from '@/tools/system/command/procage/module.js';
import type { GapDetector as ProxyGapDetector } from '@/tools/system/command/proxy/gap-detector.js';
import { GapReason as ProxyGapReason } from '@/tools/system/command/proxy/gap-reason.js';
import { UnsupportedError as ProxyUnsupportedError } from '@/tools/system/command/proxy/unsupported-error.js';
import type { Ro } from '@/core/readonly/ro.js';

const MODULE_IMPORT_INCREMENT = 1;

const NO_MODULE_IMPORTS = 0;

const NO_PROXY_CALL_COUNT = 0;

const SINGLE_CAGE_CALL_COUNT = 1;

const SINGLE_MODULE_IMPORT_COUNT = 1;

const SINGLE_PROXY_CALL_COUNT = 1;

/**
 * Handles the decide operation.
 *
 * @returns The resulting value.
 */
const decide = async (): Promise<boolean> => await Promise.resolve(true);

/**
 * Handles the loader for operation.
 *
 * @param api The api input.
 * @returns The resulting value.
 */
const loaderFor = (api: ProcageModule): ProcageApiSource => ({
  /**
   * Loads the configured value.
   *
   * @returns The resulting value.
   */
  load: async (): Promise<ProcageModule> => await Promise.resolve(api),
});

/**
 * Handles the cage for operation.
 *
 * @param api The api input.
 * @param gap The gap input.
 * @returns The resulting value.
 */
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
  let imports = NO_MODULE_IMPORTS;
  const loader = new LoadProcageApi(async (): Promise<ProcageModule> => {
    imports += MODULE_IMPORT_INCREMENT;
    await Promise.resolve();
    return api;
  });
  expect(await loader.load()).toBe(api);
  expect(await loader.load()).toBe(api);
  expect(imports).toBe(SINGLE_MODULE_IMPORT_COUNT);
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
  const policy = Policy.preset('agent_workspace', { workspace: '/tmp' });
  const cage = actual.cage(policy, {
    acceptSpawnSnapshot: true,
    relax: ['signals-same-user', 'no-unix-sockets'],
    violations: true,
  });
  expect(typeof cage.spawn).toBe('function');
});

it('accepts built external glob policies in real procage', async (): Promise<void> => {
  const actual = await new LoadProcageApi().load();
  const preset = actual.policy.preset('agent_workspace', { workspace: '/tmp' }).toJSON();
  const doc = new BuildPolicy().build(
    commandFixtures.cagedInput({ externalGlobs: ['/tmp/**/settings/**'] }),
    preset,
  );
  expect(() => Policy.fromJSON(doc)).not.toThrow();
});

it('creates direct cages without a proxy', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const fake = procageFixtures.fakeProcage();
    const cage = await cageFor(fake.api).create({
      ctx,
      input: commandFixtures.cagedInput(),
    });
    expect(typeof cage.spawn).toBe('function');
    expect(fake.calls).toEqual({ cages: SINGLE_CAGE_CALL_COUNT, withProxy: NO_PROXY_CALL_COUNT });
  });
});

it('creates proxied cages', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const input = commandFixtures.cagedInput({ network: decide });
    const fake = procageFixtures.fakeProcage();
    await cageFor(fake.api).create({
      ctx,
      input,
    });
    expect(fake.calls).toEqual({ cages: SINGLE_CAGE_CALL_COUNT, withProxy: SINGLE_PROXY_CALL_COUNT });
  });
});

it('maps direct policy and cage failures to unsupported errors', async (): Promise<void> => {
  await contextFixture.withContext(async ({ ctx }): Promise<void> => {
    const input = commandFixtures.cagedInput();

    /**
     * Handles the expect policy failure operation.
     *
     * @param api The api input.
     * @param message The message input.
     */
    const expectPolicyFailure = async (api: ProcageModule, message: string): Promise<void> => {
      await expect(cageFor(api).create({ ctx, input })).rejects.toMatchObject({
        code: 'unsupported',
        message,
      });
    };
    const policyFail = procageFixtures.fakeProcage({ policyError: 'bad policy' });
    await expectPolicyFailure(policyFail.api, 'exec policy rejected: bad policy');
    const cageFail = procageFixtures.fakeProcage({ cageError: 'bad cage' });
    await expectPolicyFailure(cageFail.api, 'exec policy rejected: bad cage');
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
    const gap: ProxyGapDetector = {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      reason: (): string => 'proxy gap reason',
    };
    await expect(cageFor(proxyFail.api, gap).create(plan)).rejects.toThrow(ProxyUnsupportedError);
    await expect(cageFor(proxyFail.api, gap).create(plan)).rejects.toThrow('proxy gap reason');
  });
});
