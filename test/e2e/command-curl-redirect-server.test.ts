import {
  crossLab,
  makeProbe,
  type Probe,
  sameLab,
} from './command-security-support-http.js';
import {
  magic0,
  magic302,
  magic303,
} from '../magic-numbers.js';
import { namedKey24, namedKey25 } from '../named-keys.js';
import {
  suite,
  suiteCase,
  type SuiteCase,
} from './command-security-support.js';
import { curlTool } from '../../src/tools/curl.js';
import { expect } from 'vitest';
import { runSpec } from '../helpers.js';

const REDIRECT_303_TITLE = 'rewrites a 303 POST to a safe bodyless GET across origins';
const TEST_TITLES = <const>{ sameOrigin: 'rewrites a same-origin 302 POST after the policy' };

const CASES: readonly SuiteCase[] = [
  suiteCase('follows a bodyless cross-origin GET with safe headers', async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await crossLab(magic302, { body: 'ok', probe });
    const { result } = await runSpec(
      curlTool,
      { headers: { [namedKey24]: 'text/plain' }, url: `${lab.source.url}/start` },
      lab.sb,
    );
    expect(probe.value().headers?.accept).toBe('text/plain');
    expect(result.stdout).toEqual(Buffer.from('ok'));
  }),
  suiteCase(REDIRECT_303_TITLE, async (): Promise<void> => {
    const seen: Probe = makeProbe();
    const lab = await crossLab(magic303, { body: 'ok', probe: seen });
    const run = await runSpec(
      curlTool,
      {
        body: 'payload',
        method: 'POST',
        url: `${lab.source.url}/start`,
      },
      lab.sb,
    );
    expect(run.result.stdout.toString()).toBe('ok');
    expect(seen.value().method).toBe('GET');
    expect(seen.value().body).toHaveLength(magic0);
  }),
  suiteCase(TEST_TITLES.sameOrigin, async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await sameLab(magic302, probe);
    const run = await runSpec(
      curlTool,
      {
        body: 'payload',
        method: 'POST',
        url: `${lab.fixture.url}/start`,
      },
      lab.sb,
    );
    expect(probe.value().method).toBe('GET');
    expect(probe.value().body).toHaveLength(magic0);
    expect(run.result.stdout.toString()).toBe('ok');
  }),
  suiteCase('keeps credentials on a same-origin redirect', async (): Promise<void> => {
    const probe: Probe = makeProbe();
    const lab = await sameLab(magic302, probe);
    const run = await runSpec(
      curlTool,
      { headers: { [namedKey25]: 'Bearer secret' }, url: `${lab.fixture.url}/start` },
      lab.sb,
    );
    expect(run.result.stdout.toString()).toBe('ok');
    expect(probe.value().headers?.authorization).toBe('Bearer secret');
  }),
];

suite('curl redirect security', CASES);
