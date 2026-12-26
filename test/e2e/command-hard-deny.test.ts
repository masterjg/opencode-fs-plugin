import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { expect, it } from 'vitest';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { commandTool } from '../../src/tools/command.js';
import { externalProbeScript } from './command-external-probe.js';
import { jsonRecordOf } from '../values.js';
import { ZERO } from '../../src/core/numbers.js';
it('allows writing trust-handoff paths inside the workspace', async (): Promise<void> => {
  const { sb } = await makeSandbox('fs-command-trust-');
  const script: string = [
    "const fs=require('node:fs');",
    "fs.mkdirSync('.git/hooks',{recursive:true});",
    "fs.writeFileSync('.git/hooks/pre-commit','ok');",
  ].join('');
  const result: RunSpecResult<unknown> = await runSpec(commandTool, { args: ['-e', script], command: 'node' }, sb, {
    allowCommands: ['node'],
  });
  const body: Record<string, unknown> = jsonRecordOf(result.result.stdout.toString(), 'trust-handoff output');
  expect(body).toMatchObject({ exitCode: ZERO, sandboxBlocked: false });
  expect(await fs.readFile(path.join(sb.root, '.git/hooks/pre-commit'), 'utf8')).toBe('ok');
});
it('grants read, write, and exec for permitted external directories', async (): Promise<void> => {
  const { sb } = await makeSandbox('fs-command-perm-');
  const { root: external } = await makeSandbox('fs-command-ext-');
  const script: string = externalProbeScript(external);
  const result: RunSpecResult<unknown> = await runSpec(commandTool, { args: ['-e', script], command: 'node' }, sb, {
    allowCommands: ['node'],
    permissionRules: [{
      action: 'external_directory',
      effect: 'allow',
      resource: `${external}/**`,
    }],
  });
  const body: Record<string, unknown> = jsonRecordOf(result.result.stdout.toString(), 'external permission output');
  expect(body).toMatchObject({ ...{ exitCode: ZERO, sandboxBlocked: false }, ...{ stdout: 'data:ok' } });
});
