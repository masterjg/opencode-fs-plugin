import { BACKGROUND_CASES, backgroundCase } from './plugin-support-background.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  type Harness,
  requireCleanup,
  setupContext,
  trackedRoot,
} from './plugin-support-harness.js';
import { register, runTool } from './plugin-support-tools.js';
import { denyAllPermission } from './command-mock-runtime.js';
import { EXECUTION_CASES } from './plugin-support-execution.js';
import { makePluginHarness } from '../helpers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import plugin from '../../src/index.js';
import { REGISTRATION_CASES } from './plugin-support-registration.js';

const freshHarness = async (): Promise<Harness> => makePluginHarness(await trackedRoot());

const permissionDenial = async (): Promise<void> => {
  const harness: Harness = await freshHarness();
  denyAllPermission(harness);
  await plugin.setup(setupContext(harness.context));
  await expect(runTool(
    harness.editor,
    'mkdir',
    { path: 'one' },
  )).rejects.toThrow('denied');
};

const failingDispose = async function failingDispose(): Promise<never> {
  await Promise.resolve();
  const message: string = 'dispose failed';
  throw new Error(message);
};

const cleanupFailure: () => Promise<void> = async () => {
  const harness: Harness = await freshHarness();
  harness.context.tool.transform = async (callback): Promise<{ dispose: () => Promise<void> }> => {
    await Promise.resolve();
    callback(harness.editor);
    return { dispose: failingDispose };
  };
  const cleanup = requireCleanup(await plugin.setup(setupContext(harness.context)));
  expect((): unknown => Reflect.apply(
    cleanup,
    NO_VALUE,
    [],
  )).not.toThrow();
  await Promise.resolve();
  await Promise.resolve();
};

describe('plugin registration', (): void => {
  register([...REGISTRATION_CASES, ...BACKGROUND_CASES.map(backgroundCase)]);
});

describe('plugin execution', (): void => {
  register(EXECUTION_CASES);
  it('propagates permission denials', permissionDenial);
  it('ignores a failing tool transformation cleanup', cleanupFailure);
});
