import * as os from 'node:os';
import * as path from 'node:path';
import {
  type FakeToolContext,
  makeSandbox,
  makeToolContext,
  pathExists,
  prepareRun,
  runSpec,
} from '../helpers.js';
import { jsonRecordOf, stringOf } from '../values.js';
import { outsideLink, sandbox } from './command-security-support-env.js';
import { type PermissionAssertInput, PermissionGate } from '../../src/core/permissions.js';
import { suite, type SuiteCase } from './command-security-support.js';
import { commandTool } from '../../src/tools/command.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { magic1 } from '../magic-numbers.js';
import { runContext } from './command-support-cli-outcome.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Permission gate plus the recorded requests for one sandbox. */
interface ExternalGate {
  readonly gate: PermissionGate;
  readonly gateFor: (action: string) => PermissionGate;
  readonly requests: () => readonly PermissionAssertInput[];
}

/**
 * Builds a permission gate that records requests and denies external access.
 *
 * @param context - Tool context.
 * @param sb - Sandbox.
 * @returns The gate, gate factory and recorded requests.
 */
const externalGate = function externalGate(
  context: DeepReadonly<FakeToolContext>,
  sb: DeepReadonly<Sandbox>,
): ExternalGate {
  const requests: PermissionAssertInput[] = [];
  const assert = async (request: PermissionAssertInput): Promise<void> => {
    await Promise.resolve();
    requests.push(request);
    if (request.action === 'external_directory') {
      throw new Error('external denied by test');
    }
  };
  const gateFor = (action: string): PermissionGate =>
    new PermissionGate(
      context,
      action,
      (full: string): string => sb.resource(full),
      assert,
    );
  return {
    gate: gateFor('fs_command'),
    gateFor,
    requests: (): readonly PermissionAssertInput[] => requests,
  };
};

const CASES: readonly SuiteCase[] = [
  [
    'asserts the canonical external directory and runs there',
    async (): Promise<void> => {
      const sb: Sandbox = await sandbox();
      const realOutside: string = await outsideLink(sb.root);
      const input: Record<string, unknown> = {
        args: ['-e', 'process.stdout.write(process.cwd())'],
        command: 'node',
        cwd: 'outside-link',
      };

      const run = await runSpec(
        commandTool,
        input,
        sb,
        { allowCommands: ['node'] },
      );
      const body: Record<string, unknown> = jsonRecordOf(run.result.stdout.toString(), 'command stdout');
      expect(stringOf(body.stdout, 'stdout')).toBe(realOutside);
      const external: PermissionAssertInput | undefined = run.requests.find(
        (request: PermissionAssertInput): boolean => request.action === 'external_directory',
      );
      expect(external?.resources).toEqual([`${realOutside}/*`]);
    },
  ],
  [
    'denies the external boundary before spawning',
    async (): Promise<void> => {
      const made: { root: string; sb: Sandbox } = await makeSandbox('fs-security-');
      const realOutside: string = await outsideLink(made.root);
      const marker: string = path.join(realOutside, 'spawned.txt');
      const context: FakeToolContext = makeToolContext();
      const helper: ExternalGate = externalGate(context, made.sb);
      const raw: Record<string, unknown> = {
        args: ['-e', `require("fs").writeFileSync(${JSON.stringify(marker)}, "x")`],
        command: 'node',
        cwd: 'outside-link',
      };
      const parsed = prepareRun(
        commandTool,
        raw,
        made.sb,
      ).input;
      const contextWithGate = runContext(made.sb, {
        permission: helper.gate,
        permissionFor: helper.gateFor,
        tmpdir: os.tmpdir(),
      });

      await expect(commandTool.run(
        contextWithGate,
        parsed,
        {},
      )).rejects.toThrow('external denied by test');
      expect(helper.requests().map((request: PermissionAssertInput): string => request.action)).toEqual([
        'fs_command',
        'external_directory',
      ]);
      expect(helper.requests()[magic1]?.resources).toEqual([`${realOutside}/*`]);
      expect(await pathExists(marker)).toBe(false);
    },
  ],
];

suite('command cwd symlink boundary', CASES);
