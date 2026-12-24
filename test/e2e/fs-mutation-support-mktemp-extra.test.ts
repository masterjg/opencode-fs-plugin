import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { aroundEach, expect } from 'vitest';
import {
  expectCreated,
  output,
  runMktemp,
} from './fs-mutation-support-mktemp.js';
import { expectDenied, expectRequested } from './fs-mutation-support-asserts.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { describeJsonScenarios } from './fs-mutation-support-scenario-table.js';
import { installMutationRuntime } from './fs-mutation-support-runtime.js';
import { mktempTool } from '../../src/tools/mktemp.js';
import { NUMBER_260 } from '../numbers.js';
import type { RunSpecResult } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

aroundEach(installMutationRuntime);

const Q1: unknown = [
  {
    name: 'gates an outside tmpdir and creates nothing when denied',
    run: ZERO,
    title: 'mktemp hardening',
  },
  {
    name: 'gates a tmpdir symlink by its outside target',
    run: ONE,
    title: 'mktemp hardening',
  },
  {
    name: 'maps a creation failure to a stable error code',
    run: TWO,
    title: 'mktemp hardening',
  },
];

type AllowRunner = (input: unknown, outside: string) => Promise<RunSpecResult<unknown>>;

/** Asserts an external-directory request for one outside tree. */
const expectOutsideRequest = (result: DeepReadonly<RunSpecResult<unknown>>, outside: string): void => {
  expectRequested(
    result,
    'external_directory',
    [`${outside}/*`],
  );
};

/** Binds a denied-then-allowed mktemp flow to one sandbox. */
const deniedAllow = (sb: DeepReadonly<Sandbox>): AllowRunner => {
  const run: AllowRunner = async (input, outside): Promise<RunSpecResult<unknown>> => {
    await expectDenied({
      input,
      sb,
      spec: mktempTool,
    });
    expect(await fs.readdir(outside)).toEqual([]);
    return await runMktemp(sb, input);
  };
  return run;
};

describeJsonScenarios(Q1, [
  async function outsideDenied({ outside, sb }): Promise<void> {
    const input = { template: 't.XXX', tmpdir: outside };
    const allowed: RunSpecResult<unknown> = await deniedAllow(sb)(input, outside);
    await expectCreated(allowed, path.join(outside, 't.000'));
    expectOutsideRequest(allowed, outside);
  },
  async function symlinkDenied(context): Promise<void> {
    const { root, sb } = context;
    const outside: string = context.outside;
    const linkTarget: string = path.join(root, 'tmplink');
    await fs.symlink(
      outside,
      linkTarget,
      'dir',
    );
    const input = { template: 't.XXX', tmpdir: 'tmplink' };
    const allowed: RunSpecResult<unknown> = await deniedAllow(sb)(input, outside);
    expect(output(allowed)).toBe(`${outside}/t.000`);
    expectOutsideRequest(allowed, outside);
  },
  async function creationFailure({ root, sb }): Promise<void> {
    const longTemplate: string = `${'a'.repeat(NUMBER_260)}.XXX`;
    const request: Promise<RunSpecResult<unknown>> = runMktemp(sb, { template: longTemplate, tmpdir: root });
    await expect(request).rejects.toMatchObject({ code: 'io' });
  },
]);
