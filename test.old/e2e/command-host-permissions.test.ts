import { expect, it } from 'vitest';
import {
  type FakeEditor,
  makePluginHarness,
  makeSandbox,
} from '../helpers.js';
import {
  requireCleanup,
  setupContext,
} from './plugin-support-harness.js';
import type { Cleanup } from '@opencode/plugin/promise/plugin';
import { externalProbeScript } from './command-external-probe.js';
import type { PermissionRule } from '../../src/core/permissions.js';
import plugin from '../../src/index.js';
import type { Ro } from '../../src/core/readonly.js';
import { runTool } from './plugin-support-tools.js';
import { ZERO } from '../../src/core/numbers.js';

interface HostSource {
  readonly get: (input: Ro<Record<string, unknown>>) => Promise<unknown>;
}
interface StartedHost {
  readonly calls: readonly string[];
  readonly cleanup: Cleanup;
  readonly editor: FakeEditor;
  readonly permissionRequests: readonly unknown[];
}

const recordingSource = function recordingSource(
  record: (input: Ro<Record<string, unknown>>) => void,
  result: unknown,
): HostSource {
  return {
    get: async (input: Ro<Record<string, unknown>>): Promise<unknown> => {
      await Promise.resolve();
      record(input);
      return result;
    },
  };
};

const startHost = async function startHost(root: string, external: string): Promise<StartedHost> {
  const calls: string[] = [];
  const rules: readonly PermissionRule[] = [{
    action: 'external_directory',
    effect: 'allow',
    resource: `${external}/**`,
  }];
  const harness = makePluginHarness(root);
  harness.context.agent = recordingSource(
    (input): void => {
      calls.push(`agent:${JSON.stringify(input)}`);
    },
    { data: { permissions: rules } },
  );
  harness.context.session = recordingSource(
    (input): void => {
      calls.push(`session:${JSON.stringify(input)}`);
    },
    { permissions: [] },
  );
  const cleanup: Cleanup = requireCleanup(await plugin.setup(setupContext(harness.context)));
  return {
    calls,
    cleanup,
    editor: harness.editor,
    permissionRequests: harness.permissionRequests,
  };
};

it('grants the command sandbox from host permission rules', async (): Promise<void> => {
  const { root } = await makeSandbox('fs-plugin-host-perm-');
  const { root: external } = await makeSandbox('fs-plugin-host-ext-');
  const started: StartedHost = await startHost(root, external);
  try {
    const result = await runTool(
      started.editor,
      'command',
      { args: ['-e', externalProbeScript(external)], command: 'node' },
    );
    expect(JSON.parse(result.content)).toMatchObject({
      exitCode: ZERO,
      sandboxBlocked: false,
      stdout: 'data:ok',
    });
    expect(started.permissionRequests).toContainEqual(expect.objectContaining({
      action: 'fs_command',
      resources: ['node'],
    }));
    expect(started.calls).toEqual([
      `agent:{"agentID":"worker","location":{"directory":${JSON.stringify(root)}}}`,
      'session:{"sessionID":"ses_test"}',
    ]);
  } finally {
    await Promise.resolve(started.cleanup());
  }
});
