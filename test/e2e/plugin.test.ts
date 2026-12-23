import { BACKGROUND_CASES, backgroundCase } from './plugin-support-background.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  type Harness,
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

const cleanupFailure = async (): Promise<void> => {
  const harness = await freshHarness();
  harness.context.tool.transform = async (callback): Promise<{ dispose: () => Promise<void> }> => {
    await Promise.resolve();
    callback(harness.editor);
    return {
      dispose: async (): Promise<never> => {
        await Promise.resolve();
        throw new Error('dispose failed');
      },
    };
  };
  const cleanup: unknown = await plugin.setup(setupContext(harness.context));
  if (typeof cleanup !== 'function') {
    throw new TypeError('plugin setup returned no cleanup');
  }
  expect((): void => {
    Reflect.apply(
      cleanup,
      NO_VALUE,
      [],
    );
  }).not.toThrow();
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
