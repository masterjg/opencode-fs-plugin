import {
  crossLab,
  makeProbe,
  type Probe,
  sameLab,
} from './command-security-support-http.js';
import { namedKey24, namedKey25 } from '../named-keys.js';
import { runSpec, type RunSpecResult } from '../helpers.js';
import {
  suite,
  suiteCase,
  type SuiteCase,
} from './command-security-support.js';
import { curlTool } from '../../src/tools/curl.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
const TEST_TITLES = <const>{ sameOrigin: 'rewrites a same-origin 302 POST after the policy' };

type RedirectResult = Promise<RunSpecResult<unknown>>;

const redirectRun = async (
  sb: DeepReadonly<Sandbox>,
  input: Readonly<Record<string, unknown>>,
): RedirectResult => await runSpec(
  curlTool,
  input,
  sb,
);

const expectBodyGet = function expectBodyGet(
  probe: DeepReadonly<Probe>,
  run: DeepReadonly<RunSpecResult<unknown>>,
): void {
  expect(run.result.stdout.toString()).toBe('ok');
  expect(probe.value().method).toBe('GET');
  expect(probe.value().body).toHaveLength(mv('magic0'));
};

const REDIRECT_CASES: SuiteCase[] = [
  suiteCase('follows a bodyless cross-origin GET with safe headers', async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await crossLab(mv('magic302'), { body: 'ok', probe });
    const run = await redirectRun(lab.sb, {
      headers: { [namedKey24]: 'text/plain' },
      url: `${lab.source.url}/start`,
    });
    expect(probe.value().headers?.accept).toBe('text/plain');
    expect(run.result.stdout).toEqual(Buffer.from('ok'));
  }),
  suiteCase('rewrites a 303 POST to a safe bodyless GET across origins', async (): Promise<void> => {
    const seen = makeProbe();
    const lab = await crossLab(mv('magic303'), { body: 'ok', probe: seen });
    expectBodyGet(seen, await redirectRun(lab.sb, {
      body: 'payload',
      method: 'POST',
      url: `${lab.source.url}/start`,
    }));
  }),
  suiteCase(TEST_TITLES.sameOrigin, async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await sameLab(mv('magic302'), probe);
    const input: Record<string, unknown> = {
      body: 'payload',
      method: 'POST',
      url: `${lab.fixture.url}/start`,
    };
    expectBodyGet(probe, await redirectRun(lab.sb, input));
  }),
  suiteCase('keeps credentials on a same-origin redirect', async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await sameLab(mv('magic302'), probe);
    const run = await redirectRun(lab.sb, {
      headers: { [namedKey25]: 'Bearer secret' },
      url: `${lab.fixture.url}/start`,
    });
    expect(run.result.stdout.toString()).toBe('ok');
    expect(probe.value().headers?.authorization).toBe('Bearer secret');
  }),
];

suite('curl redirect security', REDIRECT_CASES);
